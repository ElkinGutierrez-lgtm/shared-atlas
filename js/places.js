"use strict";

/*
 * SHARED ATLAS - PLACES MODULE
 * Módulo independiente de lugares de interés.
 * No modifica visitas municipales ni el rompecabezas.
 */

(function () {
    const DATA_URL = "data/places-medellin.json";
    const STORAGE_KEY = "atlas_places_visits_v1";

    let places = [];
    let placesMap = null;
    let markersLayer = null;
    let selectedPlaceId = null;
    let activeCategory = "Todas";
    let initialized = false;

    const elements = {};

    function getElements() {
        elements.view = document.getElementById("places-view");
        elements.map = document.getElementById("places-map");
        elements.list = document.getElementById("places-list");
        elements.search = document.getElementById("places-search");
        elements.filters = document.getElementById("places-category-filter");
        elements.detail = document.getElementById("places-detail");
        elements.count = document.getElementById("places-count");
        elements.overlay = document.getElementById("places-overlay");
    }

    function loadVisits() {
        try {
            const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
            return stored && typeof stored === "object" ? stored : {};
        } catch (error) {
            console.error("No fue posible leer las visitas de lugares.", error);
            return {};
        }
    }

    function saveVisits(visits) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(visits));
    }

    function isVisited(placeId) {
        return Boolean(loadVisits()[placeId] && loadVisits()[placeId].visited);
    }

    function getCategories() {
        return ["Todas"].concat(
            Array.from(new Set(places.map(place => place.category))).sort(
                (a, b) => a.localeCompare(b, "es")
            )
        );
    }

    function renderFilters() {
        if (!elements.filters) return;

        elements.filters.innerHTML = getCategories().map(category => {
            const active = category === activeCategory ? " active" : "";
            return `
                <button type="button"
                    class="places-filter-button${active}"
                    data-place-category="${escapeHTML(category)}">
                    ${escapeHTML(category)}
                </button>`;
        }).join("");
    }

    function escapeHTML(value) {
        return String(value || "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);
    }

    function getFilteredPlaces() {
        const query = elements.search
            ? elements.search.value.trim().toLocaleLowerCase("es")
            : "";

        return places.filter(place => {
            const matchesCategory =
                activeCategory === "Todas" ||
                place.category === activeCategory;

            const searchable = [
                place.name,
                place.category,
                place.neighborhood,
                place.summary
            ].join(" ").toLocaleLowerCase("es");

            return matchesCategory && (!query || searchable.includes(query));
        });
    }

    function renderList() {
        if (!elements.list) return;

        const filtered = getFilteredPlaces();

        elements.list.innerHTML = filtered.map(place => {
            const visited = isVisited(place.id);
            const selected = selectedPlaceId === place.id;

            return `
                <button type="button"
                    class="place-card${visited ? " is-visited" : ""}${selected ? " selected" : ""}"
                    data-place-id="${escapeHTML(place.id)}">
                    <span class="place-card-category">${escapeHTML(place.category)}</span>
                    <strong>${escapeHTML(place.name)}</strong>
                    <span class="place-card-summary">${escapeHTML(place.summary)}</span>
                    <span class="place-card-status">${visited ? "VISITADO" : "PENDIENTE"}</span>
                </button>`;
        }).join("");

        if (!filtered.length) {
            elements.list.innerHTML =
                '<p class="places-empty">No hay lugares que coincidan con la búsqueda.</p>';
        }

        updateCount();
    }

    function updateCount() {
        if (!elements.count) return;

        const visits = loadVisits();
        const visited = places.filter(place =>
            visits[place.id] && visits[place.id].visited
        ).length;

        elements.count.textContent =
            `${visited} de ${places.length} lugares visitados`;
    }

    function renderDetail(place) {
        if (!elements.detail) return;

        if (!place) {
            elements.detail.innerHTML =
                '<p class="places-detail-empty">Selecciona un lugar para consultar su ficha.</p>';
            return;
        }

        const visited = isVisited(place.id);

        elements.detail.innerHTML = `
            <div class="places-detail-heading">
                <span class="place-card-category">${escapeHTML(place.category)}</span>
                <h2>${escapeHTML(place.name)}</h2>
                <p>${escapeHTML(place.neighborhood || "Medellín")}</p>
            </div>

            <p class="places-detail-summary">${escapeHTML(place.summary)}</p>

            <section class="places-detail-section">
                <h3>Historia y contexto</h3>
                <p>${escapeHTML(place.history)}</p>
            </section>

            <section class="places-detail-section">
                <h3>Interés del lugar</h3>
                <p>${escapeHTML(place.interest)}</p>
            </section>

            <section class="places-detail-section">
                <h3>Qué explorar</h3>
                <p>${escapeHTML(place.experience)}</p>
            </section>

            <section class="places-detail-section">
                <h3>Información práctica</h3>
                <p>${escapeHTML(place.practical)}</p>
            </section>

            <button type="button"
                class="places-visit-button${visited ? " visited" : ""}"
                id="places-visit-toggle"
                data-place-id="${escapeHTML(place.id)}">
                ${visited ? "Retirar visita" : "Registrar visita"}
            </button>
        `;
    }

    function createMap() {
        if (placesMap || !elements.map || typeof L === "undefined") return;

        placesMap = L.map("places-map", {
            zoomControl: true,
            scrollWheelZoom: true
        });

        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        }).addTo(placesMap);

        markersLayer = L.layerGroup().addTo(placesMap);

        renderMarkers();

        const bounds = L.latLngBounds(
            places.map(place => [place.lat, place.lng])
        );

        if (bounds.isValid()) {
            placesMap.fitBounds(bounds, { padding: [35, 35] });
        }
    }

    function renderMarkers() {
        if (!markersLayer) return;

        markersLayer.clearLayers();

        places.forEach(place => {
            const visited = isVisited(place.id);

            const marker = L.marker([place.lat, place.lng], {
                title: place.name
            });

            marker.bindPopup(`
                <strong>${escapeHTML(place.name)}</strong><br>
                <span>${escapeHTML(place.category)}</span>
            `);

            marker.on("click", () => selectPlace(place.id, false));
            marker.addTo(markersLayer);

            if (visited) {
                marker.setOpacity(1);
            }
        });
    }

    function selectPlace(placeId, moveMap) {
        const place = places.find(item => item.id === placeId);
        if (!place) return;

        selectedPlaceId = placeId;
        renderList();
        renderDetail(place);

        if (moveMap && placesMap) {
            placesMap.flyTo([place.lat, place.lng], 15, {
                duration: 0.7
            });
        }
    }

    function toggleVisit(placeId) {
        const place = places.find(item => item.id === placeId);
        if (!place) return;

        const visits = loadVisits();

        if (visits[placeId] && visits[placeId].visited) {
            delete visits[placeId];
        } else {
            visits[placeId] = {
                visited: true,
                date: new Date().toISOString()
            };
        }

        saveVisits(visits);
        renderList();
        renderDetail(place);
        renderMarkers();
        updateCount();
    }

    function activatePlacesView() {
        if (!elements.view || !elements.map) return;

        elements.view.classList.remove("hidden");
        elements.map.classList.remove("hidden");

        const territory = document.querySelector(".destination-section");
        const collection = document.getElementById("stamp-collection");
        const puzzleInfo = document.getElementById("puzzle-info");

        if (territory) territory.classList.add("hidden");
        if (collection) collection.classList.add("hidden");
        if (puzzleInfo) puzzleInfo.classList.add("hidden");

        ["map", "puzzle-map"].forEach(id => {
            const mapElement = document.getElementById(id);
            if (mapElement) mapElement.classList.add("hidden");
        });

        const mapOverlay = document.querySelector(".map-top-overlay");
        const puzzleOverlay = document.getElementById("puzzle-overlay");
        const mapCredit = document.querySelector(".map-credit");

        if (mapOverlay) mapOverlay.classList.add("hidden");
        if (puzzleOverlay) puzzleOverlay.classList.add("hidden");
        if (mapCredit) mapCredit.classList.add("hidden");

        document.querySelectorAll("[data-atlas-view]").forEach(button => {
            button.classList.toggle(
                "active",
                button.dataset.atlasView === "places"
            );
        });

        if (!placesMap) {
            createMap();
        }

        initialized = Boolean(placesMap);

        window.setTimeout(() => {
            if (placesMap) placesMap.invalidateSize();
        }, 120);
    }

    function deactivatePlacesView() {
        if (elements.view) elements.view.classList.add("hidden");
        if (elements.map) elements.map.classList.add("hidden");
    }

    function handleNavigation(event) {
        const button = event.target.closest("[data-atlas-view]");
        if (!button) return;

        if (button.dataset.atlasView === "places") {
            activatePlacesView();
        } else {
            deactivatePlacesView();
        }
    }

    function bindEvents() {
        document.addEventListener("click", handleNavigation);

        if (elements.list) {
            elements.list.addEventListener("click", event => {
                const button = event.target.closest("[data-place-id]");
                if (!button) return;
                selectPlace(button.dataset.placeId, true);
            });
        }

        if (elements.filters) {
            elements.filters.addEventListener("click", event => {
                const button = event.target.closest("[data-place-category]");
                if (!button) return;

                activeCategory = button.dataset.placeCategory;
                renderFilters();
                renderList();
            });
        }

        if (elements.search) {
            elements.search.addEventListener("input", renderList);
        }

        if (elements.detail) {
            elements.detail.addEventListener("click", event => {
                const button = event.target.closest("#places-visit-toggle");
                if (!button) return;
                toggleVisit(button.dataset.placeId);
            });
        }
    }

    async function initialize() {
        getElements();

        if (!elements.view || !elements.map || !elements.list ||
            !elements.filters || !elements.detail) {
            console.warn("Lugares: la estructura HTML todavía no está disponible.");
            return;
        }

        try {
            const response = await fetch(DATA_URL);

            if (!response.ok) {
                throw new Error("No fue posible cargar el catálogo de lugares.");
            }

            const data = await response.json();

            if (!Array.isArray(data) || !data.length) {
                throw new Error("El catálogo de lugares está vacío o tiene un formato incorrecto.");
            }

            places = data.filter(place =>
                place.id &&
                place.name &&
                place.category &&
                Number.isFinite(place.lat) &&
                Number.isFinite(place.lng)
            );

            if (places.length !== data.length) {
                throw new Error("Hay lugares con datos incompletos o coordenadas inválidas.");
            }

            renderFilters();
            renderList();
            renderDetail(null);
            updateCount();
            bindEvents();

            console.info("Módulo de lugares preparado:", places.length, "lugares.");
        } catch (error) {
            console.error("Error al inicializar Lugares:", error);
            elements.list.innerHTML =
                '<p class="places-empty">No fue posible cargar el catálogo de lugares.</p>';
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initialize);
    } else {
        initialize();
    }
})();