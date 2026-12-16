"use strict";

const DATA_URL = "data/antioquia.geojson";
const STORAGE_KEY = "atlas_antioquia_visits_v1";

const map = L.map("map", {
    zoomControl: true,
    scrollWheelZoom: true
});

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);

let geojsonLayer = null;
let puzzleMap = null;
let puzzleLayer = null;
let puzzleGeoJSONData = null;
let isPuzzleView = false;

let municipalities = [];
let selectedMunicipality = null;
let activeFilter = "all";

let visits = loadVisits();

const municipalityList = document.getElementById("municipality-list");
const searchInput = document.getElementById("municipality-search");

const card = document.getElementById("destination-card");
const visitButton = document.getElementById("visit-button");

const progressBar = document.getElementById("progress-bar");
const progressValue = document.getElementById("progress-value");

function loadVisits() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch (error) {
        console.error("No fue posible recuperar los registros:", error);
        return {};
    }
}

function saveVisits() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(visits));
}

function getMunicipalityProperties(feature) {
    const p = feature.properties || {};

    return {
        code: String(p.COD_MPIO || ""),
        name: String(p.MPIO_NOMBRE || "Municipio sin nombre"),
        region: String(p.SUBREGION || "ANTIOQUIA")
    };
}

function isVisited(code) {
    return Boolean(visits[code] && visits[code].visited);
}

function getFeatureStyle(feature) {

    const municipality = getMunicipalityProperties(feature);
    const visited = isVisited(municipality.code);

    const selected =
        selectedMunicipality &&
        selectedMunicipality.code === municipality.code;

    return {
        color: selected ? "#B49A66" : "#FFFFFF",
        weight: selected ? 3 : 1.1,
        opacity: 1,
        fillColor: selected
            ? "#B49A66"
            : visited
                ? "#72283D"
                : "#C8BFAF",
        fillOpacity: selected ? 0.85 : visited ? 0.78 : 0.55
    };
}

function getPuzzleFeatureStyle(feature) {

    const municipality = getMunicipalityProperties(feature);
    const visited = isVisited(municipality.code);

    const selected =
        selectedMunicipality &&
        selectedMunicipality.code === municipality.code;

    return {
        color: selected ? "#8E7040" : "#F8F5ED",
        weight: selected ? 3.2 : 2.2,
        opacity: 1,
        lineJoin: "round",
        lineCap: "round",
        fillColor: selected
            ? "#B49A66"
            : visited
                ? "#72283D"
                : "#D8D1C4",
        fillOpacity: 1
    };
}

function updateMapStyles() {

    if (geojsonLayer) {
        geojsonLayer.setStyle(getFeatureStyle);
    }

    if (puzzleLayer) {
        puzzleLayer.setStyle(getPuzzleFeatureStyle);
    }

    updatePuzzleProgress();
}

function updatePuzzleProgress() {

    const countElement = document.getElementById("puzzle-count");
    const barElement = document.getElementById("puzzle-progress-bar");
    const percentageElement = document.getElementById("puzzle-percentage");

    if (!countElement || !barElement || !percentageElement) return;

    const total = municipalities.length;
    const visitedCount = municipalities.filter(
        municipality => isVisited(municipality.code)
    ).length;

    const percentage = total
        ? Math.round((visitedCount / total) * 100)
        : 0;

    countElement.textContent = visitedCount + " / " + total;
    barElement.style.width = percentage + "%";
    percentageElement.textContent =
        percentage + "% del territorio recorrido";
}

function initializePuzzleMap() {

    if (puzzleMap || !puzzleGeoJSONData) return;

    puzzleMap = L.map("puzzle-map", {
        zoomControl: false,
        attributionControl: false,
        scrollWheelZoom: true,
        doubleClickZoom: true,
        boxZoom: false,
        keyboard: true,
        zoomSnap: 0.25,
        minZoom: 5,
        maxZoom: 11
    });

    puzzleLayer = L.geoJSON(puzzleGeoJSONData, {

        style: getPuzzleFeatureStyle,

        onEachFeature: (feature, layer) => {

            const municipality = municipalities.find(
                item => item.feature === feature
            );

            if (!municipality) return;

            layer.on("click", () => {
                selectMunicipality(municipality);
            });

            layer.on("mouseover", () => {
                layer.setStyle({
                    weight: 3,
                    color: "#B49A66"
                });
            });

            layer.on("mouseout", () => {
                puzzleLayer.resetStyle(layer);
            });
        }

    }).addTo(puzzleMap);

    const bounds = puzzleLayer.getBounds();

    if (bounds.isValid()) {
        puzzleMap.fitBounds(bounds, {
            padding: [45, 45]
        });
    }
}

function updateStatistics() {

    const visitedCount = Object.keys(visits)
        .filter(code => isVisited(code)).length;

    const total = municipalities.length;
    const remaining = total - visitedCount;

    const percentage = total
        ? Math.round((visitedCount / total) * 100)
        : 0;

    document.getElementById("visited-count").textContent = visitedCount;
    document.getElementById("remaining-count").textContent = remaining;

    const stampCount = document.getElementById("stamp-count");

    if (stampCount) {
        stampCount.textContent = visitedCount + " / " + total;
    }

    progressValue.textContent = percentage + "%";
    progressBar.style.width = percentage + "%";

    updatePuzzleProgress();
}

function renderMunicipalityList() {

    const query = searchInput.value
        .trim()
        .toLocaleLowerCase("es");

    let filtered = municipalities.filter(municipality => {

        const matchesSearch =
            municipality.name.toLocaleLowerCase("es").includes(query);

        const visited = isVisited(municipality.code);

        const matchesFilter =
            activeFilter === "all" ||
            (activeFilter === "visited" && visited) ||
            (activeFilter === "pending" && !visited);

        return matchesSearch && matchesFilter;
    });

    municipalityList.innerHTML = "";

    if (filtered.length === 0) {
        municipalityList.innerHTML =
            '<div class="empty-message">No encontramos municipios con esos criterios.</div>';
        return;
    }

    const fragment = document.createDocumentFragment();

    filtered.forEach(municipality => {

        const button = document.createElement("button");

        button.className = "municipality-item";

        if (
            selectedMunicipality &&
            selectedMunicipality.code === municipality.code
        ) {
            button.classList.add("selected");
        }

        const name = document.createElement("span");
        name.className = "municipality-name";
        name.textContent = municipality.name;

        const meta = document.createElement("span");
        meta.className = "municipality-meta";

        const region = document.createElement("span");
        region.className = "municipality-subregion";
        region.textContent = municipality.region;

        const indicator = document.createElement("span");
        indicator.className = "municipality-indicator";

        if (isVisited(municipality.code)) {
            indicator.classList.add("visited");
        }

        meta.appendChild(region);
        meta.appendChild(indicator);

        button.appendChild(name);
        button.appendChild(meta);

        button.addEventListener("click", () => {
            selectMunicipality(municipality);
        });

        fragment.appendChild(button);
    });

    municipalityList.appendChild(fragment);
}

let photoDatabasePromise = null;
let photoObjectUrls = [];
function selectMunicipality(municipality) {

    selectedMunicipality = municipality;

    card.classList.remove("hidden");

    document.getElementById("destination-name").textContent =
        municipality.name;

    document.getElementById("destination-region").textContent =
        municipality.region;

    document.getElementById("destination-code").textContent =
        "CÓDIGO MUNICIPAL · " + municipality.code;

    const visited = isVisited(municipality.code);
    const record = visits[municipality.code] || {};

    document.getElementById("destination-status").textContent =
        visited ? "VISITADO" : "PENDIENTE";

    visitButton.textContent =
        visited ? "Retirar registro de visita" : "Registrar visita";

    const details = document.getElementById("visit-details");

    details.classList.toggle("hidden", !visited);

    document.getElementById("visit-date").value =
        record.date ? record.date.substring(0, 10) : "";

    document.getElementById("visit-note").value =
        record.note || "";

    document.getElementById("visit-rating").value =
        record.rating || "";

    document.getElementById("visit-return").value =
        record.wouldReturn === true ? "yes" :
        record.wouldReturn === false ? "no" : "";

    document.getElementById("memory-feedback").textContent = "";

    renderPhotoGallery(municipality.code);

    if (geojsonLayer) {

        updateMapStyles();

        if (!isPuzzleView) {

            const bounds = L.geoJSON(municipality.feature).getBounds();

            if (bounds.isValid()) {
                map.flyToBounds(bounds, {
                    padding: [45, 45],
                    maxZoom: 10,
                    duration: 0.7
                });
            }
        }
    }

    renderMunicipalityList();
}

function toggleVisit() {

    if (!selectedMunicipality) return;

    const code = selectedMunicipality.code;

    if (isVisited(code)) {

        const confirmed = confirm(
            "¿Quieres retirar el registro de visita? " +
            "También se eliminarán los recuerdos guardados para este municipio."
        );

        if (!confirmed) return;

        delete visits[code];

    } else {

        const existingDate = new Date().toISOString().substring(0, 10);

        visits[code] = {
            visited: true,
            date: existingDate,
            note: "",
            rating: null,
            wouldReturn: null
        };
    }

    saveVisits();

    updateStatistics();
    updateMapStyles();
    renderStampCollection();

    selectMunicipality(selectedMunicipality);
}

function saveMemory() {

    if (!selectedMunicipality || !isVisited(selectedMunicipality.code)) {
        return;
    }

    const code = selectedMunicipality.code;

    const date = document.getElementById("visit-date").value;
    const note = document.getElementById("visit-note").value.trim();
    const ratingValue = document.getElementById("visit-rating").value;
    const returnValue = document.getElementById("visit-return").value;

    if (!date) {
        alert("Selecciona la fecha de la visita.");
        return;
    }

    visits[code] = {
        ...visits[code],
        visited: true,
        date: new Date(date + "T12:00:00").toISOString(),
        note: note,
        rating: ratingValue ? Number(ratingValue) : null,
        wouldReturn:
            returnValue === "yes" ? true :
            returnValue === "no" ? false : null
    };

    try {

        saveVisits();

        document.getElementById("memory-feedback").textContent =
            "Recuerdo guardado correctamente.";

    } catch (error) {

        console.error("Error al guardar el recuerdo:", error);

        alert(
            "No fue posible guardar el recuerdo. " +
            "Comprueba el almacenamiento disponible."
        );

    }
}
function initializeFilters() {

    document.querySelectorAll(".filter-button").forEach(button => {

        button.addEventListener("click", () => {

            document.querySelectorAll(".filter-button")
                .forEach(item => item.classList.remove("active"));

            button.classList.add("active");

            activeFilter = button.dataset.filter;

            renderMunicipalityList();
        });

    });

}


// ================================================
// ARCHIVO FOTOGRÁFICO · INDEXEDDB
// ================================================

const PHOTO_DB_NAME = "shared_atlas_db";
const PHOTO_DB_VERSION = 1;
const PHOTO_STORE_NAME = "photos";
const MAX_PHOTO_SIZE = 8 * 1024 * 1024;

function openPhotoDatabase() {

    if (photoDatabasePromise) {
        return photoDatabasePromise;
    }

    photoDatabasePromise = new Promise((resolve, reject) => {

        const request = indexedDB.open(
            PHOTO_DB_NAME,
            PHOTO_DB_VERSION
        );

        request.onupgradeneeded = event => {

            const database = event.target.result;

            if (!database.objectStoreNames.contains(PHOTO_STORE_NAME)) {

                const store = database.createObjectStore(
                    PHOTO_STORE_NAME,
                    { keyPath: "id" }
                );

                store.createIndex(
                    "municipalityCode",
                    "municipalityCode",
                    { unique: false }
                );

                store.createIndex(
                    "createdAt",
                    "createdAt",
                    { unique: false }
                );
            }
        };

        request.onsuccess = () => {
            resolve(request.result);
        };

        request.onerror = () => {
            reject(request.error);
        };

        request.onblocked = () => {
            reject(new Error(
                "El almacenamiento fotográfico está bloqueado."
            ));
        };

    });

    return photoDatabasePromise;
}


function getMunicipalityPhotos(code) {

    return openPhotoDatabase().then(database => {

        return new Promise((resolve, reject) => {

            const transaction = database.transaction(
                PHOTO_STORE_NAME,
                "readonly"
            );

            const index = transaction
                .objectStore(PHOTO_STORE_NAME)
                .index("municipalityCode");

            const request = index.getAll(String(code));

            request.onsuccess = () => {
                resolve(request.result || []);
            };

            request.onerror = () => {
                reject(request.error);
            };

        });

    });
}


function saveMunicipalityPhotos(code, files) {

    return openPhotoDatabase().then(database => {

        return new Promise((resolve, reject) => {

            const transaction = database.transaction(
                PHOTO_STORE_NAME,
                "readwrite"
            );

            const store = transaction.objectStore(PHOTO_STORE_NAME);

            files.forEach(file => {

                const id = window.crypto &&
                    typeof window.crypto.randomUUID === "function"
                    ? window.crypto.randomUUID()
                    : "photo-" + Date.now() + "-" +
                      Math.random().toString(36).substring(2);

                store.add({
                    id: id,
                    municipalityCode: String(code),
                    name: file.name,
                    type: file.type,
                    createdAt: new Date().toISOString(),
                    blob: file
                });

            });

            transaction.oncomplete = () => resolve();

            transaction.onerror = () => reject(transaction.error);

            transaction.onabort = () => reject(transaction.error);

        });

    });
}


function deleteMunicipalityPhoto(id) {

    return openPhotoDatabase().then(database => {

        return new Promise((resolve, reject) => {

            const transaction = database.transaction(
                PHOTO_STORE_NAME,
                "readwrite"
            );

            transaction.objectStore(PHOTO_STORE_NAME).delete(id);

            transaction.oncomplete = () => resolve();

            transaction.onerror = () => reject(transaction.error);

        });

    });
}



// ==================================================
// PHOTO LIGHTBOX CAROUSEL
// ==================================================

let photoGalleryItems = [];
let activePhotoIndex = 0;
let photoLightbox = null;
let photoTouchStartX = 0;

function ensurePhotoLightbox() {

    if (photoLightbox) return photoLightbox;

    const overlay = document.createElement("div");

    overlay.id = "photo-lightbox";
    overlay.className = "photo-lightbox";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Visor de fotografías");
    overlay.hidden = true;

    overlay.innerHTML = `
        <button class="lightbox-close"
                type="button"
                aria-label="Cerrar visor">
            &times;
        </button>

        <div class="lightbox-counter"
             aria-live="polite"></div>

        <button class="lightbox-nav lightbox-prev"
                type="button"
                aria-label="Fotografía anterior">
            &#10094;
        </button>

        <div class="lightbox-stage">
            <img class="lightbox-image" alt="">
            <div class="lightbox-caption"></div>
        </div>

        <button class="lightbox-nav lightbox-next"
                type="button"
                aria-label="Fotografía siguiente">
            &#10095;
        </button>
    `;

    document.body.appendChild(overlay);

    overlay.querySelector(".lightbox-close")
        .addEventListener("click", closePhotoLightbox);

    overlay.querySelector(".lightbox-prev")
        .addEventListener("click", () => navigatePhoto(-1));

    overlay.querySelector(".lightbox-next")
        .addEventListener("click", () => navigatePhoto(1));

    overlay.addEventListener("click", event => {

        if (event.target === overlay) {
            closePhotoLightbox();
        }

    });

    overlay.addEventListener("touchstart", event => {

        photoTouchStartX = event.changedTouches[0].clientX;

    }, { passive: true });

    overlay.addEventListener("touchend", event => {

        const difference =
            event.changedTouches[0].clientX - photoTouchStartX;

        if (Math.abs(difference) > 55) {
            navigatePhoto(difference < 0 ? 1 : -1);
        }

    }, { passive: true });

    document.addEventListener("keydown", event => {

        if (overlay.hidden) return;

        if (event.key === "Escape") {
            closePhotoLightbox();
        }

        if (event.key === "ArrowRight") {
            navigatePhoto(1);
        }

        if (event.key === "ArrowLeft") {
            navigatePhoto(-1);
        }

    });

    photoLightbox = overlay;

    return overlay;
}


function openPhotoLightbox(index) {

    if (!photoGalleryItems.length) return;

    const overlay = ensurePhotoLightbox();

    activePhotoIndex = index;

    overlay.hidden = false;

    document.body.classList.add("photo-lightbox-open");

    updatePhotoLightbox();

    overlay.querySelector(".lightbox-close").focus();

}


function updatePhotoLightbox() {

    const overlay = photoLightbox;

    if (!overlay || !photoGalleryItems.length) return;

    const photo = photoGalleryItems[activePhotoIndex];

    overlay.querySelector(".lightbox-image").src = photo.url;

    overlay.querySelector(".lightbox-image").alt = photo.name;

    overlay.querySelector(".lightbox-caption").textContent =
        photo.name;

    overlay.querySelector(".lightbox-counter").textContent =
        (activePhotoIndex + 1) + " / " + photoGalleryItems.length;

    overlay.querySelector(".lightbox-prev").disabled =
        photoGalleryItems.length <= 1;

    overlay.querySelector(".lightbox-next").disabled =
        photoGalleryItems.length <= 1;

}


function navigatePhoto(direction) {

    if (!photoGalleryItems.length) return;

    activePhotoIndex =
        (activePhotoIndex + direction + photoGalleryItems.length)
        % photoGalleryItems.length;

    updatePhotoLightbox();

}


function closePhotoLightbox() {

    if (!photoLightbox) return;

    photoLightbox.hidden = true;

    document.body.classList.remove("photo-lightbox-open");

}

function clearPhotoObjectUrls() {
    closePhotoLightbox();
    photoGalleryItems = [];

    photoObjectUrls.forEach(url => {
        URL.revokeObjectURL(url);
    });

    photoObjectUrls = [];
}


async function renderPhotoGallery(code) {

    const gallery = document.getElementById("photo-gallery");
    const feedback = document.getElementById("photo-feedback");

    if (!gallery || !feedback) return;

    clearPhotoObjectUrls();

    gallery.replaceChildren();

    feedback.textContent = "Consultando archivo fotográfico...";

    try {

        const photos = await getMunicipalityPhotos(code);

        if (
            !selectedMunicipality ||
            selectedMunicipality.code !== code
        ) {
            return;
        }

        feedback.textContent = "";

        if (photos.length === 0) {

            const empty = document.createElement("p");

            empty.className = "photo-empty";
            empty.textContent =
                "Todavía no hay fotografías registradas para este destino.";

            gallery.appendChild(empty);

            return;
        }

        photos.sort((a, b) =>
            new Date(b.createdAt) - new Date(a.createdAt)
        );

        photoGalleryItems = [];

        photos.forEach(photo => {

            const item = document.createElement("figure");

            item.className = "photo-item";

            const image = document.createElement("img");

            const url = URL.createObjectURL(photo.blob);

            photoObjectUrls.push(url);

            image.src = url;
            image.alt = photo.name || "Fotografía del viaje";
            image.loading = "lazy";

            const photoIndex = photoGalleryItems.length;

            photoGalleryItems.push({
                url: url,
                name: photo.name || "Fotografía del viaje"
            });

            image.dataset.photoIndex = photoIndex;
            image.classList.add("photo-thumbnail");
            image.tabIndex = 0;
            image.setAttribute("role", "button");
            image.setAttribute(
                "aria-label",
                "Ampliar fotografía " + (photoIndex + 1)
            );

            const caption = document.createElement("figcaption");

            caption.textContent = photo.name;

            const removeButton = document.createElement("button");

            removeButton.type = "button";
            removeButton.className = "photo-delete";
            removeButton.textContent = "Eliminar";
            removeButton.dataset.photoId = photo.id;
            removeButton.setAttribute(
                "aria-label",
                "Eliminar fotografía " + photo.name
            );

            item.appendChild(image);
            item.appendChild(caption);
            item.appendChild(removeButton);

            gallery.appendChild(item);

        });

    } catch (error) {

        console.error("Error al recuperar fotografías:", error);

        feedback.textContent =
            "No fue posible consultar el archivo fotográfico.";

    }
}


async function handlePhotoSelection(event) {

    const input = event.target;

    if (!selectedMunicipality) {
        input.value = "";
        return;
    }

    const code = selectedMunicipality.code;

    const files = Array.from(input.files || []);

    if (files.length === 0) return;

    const feedback = document.getElementById("photo-feedback");

    const validFiles = [];
    const rejectedFiles = [];

    files.forEach(file => {

        const validType = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ].includes(file.type);

        if (!validType) {
            rejectedFiles.push(file.name + ": formato no permitido.");
            return;
        }

        if (file.size > MAX_PHOTO_SIZE) {
            rejectedFiles.push(file.name + ": supera los 8 MB.");
            return;
        }

        if (file.size === 0) {
            rejectedFiles.push(file.name + ": archivo vacío.");
            return;
        }

        validFiles.push(file);

    });

    input.value = "";

    if (validFiles.length === 0) {

        feedback.textContent = rejectedFiles.join(" ");

        return;
    }

    feedback.textContent = "Guardando fotografías...";

    try {

        await saveMunicipalityPhotos(code, validFiles);

        if (
            !selectedMunicipality ||
            selectedMunicipality.code !== code
        ) {
            return;
        }

        feedback.textContent =
            validFiles.length +
            (validFiles.length === 1
                ? " fotografía incorporada."
                : " fotografías incorporadas.");

        if (rejectedFiles.length > 0) {
            feedback.textContent +=
                " Archivos rechazados: " + rejectedFiles.join(" ");
        }

        await renderPhotoGallery(code);

    } catch (error) {

        console.error("Error al guardar fotografías:", error);

        feedback.textContent =
            "No fue posible guardar las fotografías.";

    }
}


async function handlePhotoDeletion(event) {

    const thumbnail = event.target.closest(".photo-thumbnail");

    if (thumbnail) {

        const index = Number(thumbnail.dataset.photoIndex);

        if (Number.isInteger(index)) {
            openPhotoLightbox(index);
        }

        return;
    }

    const button = event.target.closest(".photo-delete");

    if (!button) return;

    const photoId = button.dataset.photoId;

    if (!photoId || !selectedMunicipality) return;

    const code = selectedMunicipality.code;

    const confirmed = confirm(
        "¿Quieres eliminar esta fotografía del archivo del municipio?"
    );

    if (!confirmed) return;

    try {

        await deleteMunicipalityPhoto(photoId);

        if (
            selectedMunicipality &&
            selectedMunicipality.code === code
        ) {
            await renderPhotoGallery(code);
        }

    } catch (error) {

        console.error("Error al eliminar fotografía:", error);

        document.getElementById("photo-feedback").textContent =
            "No fue posible eliminar la fotografía.";

    }
}


// ==================================================
// COLECCIÓN DE ESTAMPILLAS
// ==================================================

let activeStampFilter = "all";

function renderStampCollection() {

    const grid = document.getElementById("stamp-grid");

    if (!grid || !municipalities.length) return;

    const earnedCount = municipalities.filter(
        municipality => isVisited(municipality.code)
    ).length;

    const total = municipalities.length;

    const percentage = total
        ? Math.round((earnedCount / total) * 100)
        : 0;

    document.getElementById("stamp-count").textContent =
        earnedCount + " / " + total;

    document.getElementById("stamp-progress-value").textContent =
        earnedCount + " / " + total;

    document.getElementById("stamp-progress-bar").style.width =
        percentage + "%";

    grid.replaceChildren();

    const fragment = document.createDocumentFragment();

    municipalities.forEach((municipality, index) => {

        const earned = isVisited(municipality.code);

        if (
            activeStampFilter === "earned" && !earned ||
            activeStampFilter === "pending" && earned
        ) {
            return;
        }

        const record = visits[municipality.code] || {};

        const stamp = document.createElement("button");

        stamp.type = "button";
        stamp.className = "stamp-card" + (
            earned ? " is-earned" : " is-pending"
        );

        stamp.dataset.code = municipality.code;

        const frame = document.createElement("span");
        frame.className = "stamp-frame";

        const number = document.createElement("span");
        number.className = "stamp-number";
        number.textContent =
            String(index + 1).padStart(3, "0") + " / " +
            String(total).padStart(3, "0");

        const symbol = document.createElement("span");
        symbol.className = "stamp-symbol";
        symbol.textContent = earned ? "✦" : "◇";

        const name = document.createElement("span");
        name.className = "stamp-name";
        name.textContent = municipality.name;

        const region = document.createElement("span");
        region.className = "stamp-region";
        region.textContent = municipality.region;

        const code = document.createElement("span");
        code.className = "stamp-code";
        code.textContent = municipality.code;

        const status = document.createElement("span");
        status.className = "stamp-status";

        status.textContent = earned
            ? "ESTAMPA OBTENIDA"
            : "POR DESCUBRIR";

        const date = document.createElement("span");
        date.className = "stamp-date";

        date.textContent = earned && record.date
            ? record.date.substring(0, 10)
            : "ANTIOQUIA · COLOMBIA";

        frame.append(
            number,
            symbol,
            name,
            region,
            code,
            status,
            date
        );

        stamp.appendChild(frame);

        fragment.appendChild(stamp);

    });

    grid.appendChild(fragment);

    if (!grid.children.length) {

        const empty = document.createElement("p");

        empty.className = "stamp-empty";

        empty.textContent =
            activeStampFilter === "earned"
                ? "Todavía no hemos obtenido estampillas."
                : "¡Toda la colección está completa!";

        grid.appendChild(empty);
    }
}


// --------------------------------------------------
// CAMBIO ENTRE TERRITORIO Y COLECCIÓN
// --------------------------------------------------

function switchAtlasView(view) {

    const territory = document.querySelector(
        ".destination-section"
    );

    const collection = document.getElementById(
        "stamp-collection"
    );

    const puzzleInfo = document.getElementById("puzzle-info");
    const mapElement = document.getElementById("map");
    const puzzleElement = document.getElementById("puzzle-map");

    const mapOverlay = document.querySelector(".map-top-overlay");
    const puzzleOverlay = document.getElementById("puzzle-overlay");
    const mapCredit = document.querySelector(".map-credit");

    const buttons = document.querySelectorAll(
        "[data-atlas-view]"
    );

    const showCollection = view === "collection";
    const showPuzzle = view === "puzzle";

    isPuzzleView = showPuzzle;

    territory.classList.toggle(
        "hidden",
        showCollection || showPuzzle
    );

    collection.classList.toggle(
        "hidden",
        !showCollection
    );

    puzzleInfo.classList.toggle(
        "hidden",
        !showPuzzle
    );

    mapElement.classList.toggle(
        "hidden",
        showPuzzle
    );

    puzzleElement.classList.toggle(
        "hidden",
        !showPuzzle
    );

    mapOverlay.classList.toggle(
        "hidden",
        showPuzzle
    );

    puzzleOverlay.classList.toggle(
        "hidden",
        !showPuzzle
    );

    mapCredit.classList.toggle(
        "hidden",
        showPuzzle
    );

    buttons.forEach(button => {

        button.classList.toggle(
            "active",
            button.dataset.atlasView === view
        );

    });

    if (showCollection) {
        renderStampCollection();
    }

    if (showPuzzle) {

        initializePuzzleMap();
        updatePuzzleProgress();

        window.setTimeout(() => {

            if (!puzzleMap || !puzzleLayer) return;

            puzzleMap.invalidateSize();

            const bounds = puzzleLayer.getBounds();

            if (bounds.isValid()) {
                puzzleMap.fitBounds(bounds, {
                    padding: [45, 45]
                });
            }

            updateMapStyles();

        }, 80);
    }

    if (view === "territory") {

        window.setTimeout(() => {
            map.invalidateSize();
        }, 80);
    }
}


// --------------------------------------------------
// FILTROS DE LA COLECCIÓN
// --------------------------------------------------

function initializeStampCollection() {

    document.querySelectorAll("[data-atlas-view]")
        .forEach(button => {

            button.addEventListener("click", () => {
                switchAtlasView(button.dataset.atlasView);
            });

        });

    document.querySelectorAll("[data-stamp-filter]")
        .forEach(button => {

            button.addEventListener("click", () => {

                activeStampFilter =
                    button.dataset.stampFilter;

                document.querySelectorAll("[data-stamp-filter]")
                    .forEach(filter => {

                        filter.classList.toggle(
                            "active",
                            filter === button
                        );

                    });

                renderStampCollection();

            });

        });

    document.getElementById("stamp-grid")
        .addEventListener("click", event => {

            const stamp = event.target.closest(".stamp-card");

            if (!stamp) return;

            const municipality = municipalities.find(
                item => item.code === stamp.dataset.code
            );

            if (!municipality) return;

            switchAtlasView("territory");

            selectMunicipality(municipality);

        });

}

async function initializeAtlas() {

    try {

        const response = await fetch(DATA_URL);

        if (!response.ok) {
            throw new Error("No se pudo cargar antioquia.geojson");
        }

        const data = await response.json();

        if (
            data.type !== "FeatureCollection" ||
            !Array.isArray(data.features)
        ) {
            throw new Error("El archivo geográfico no tiene el formato esperado.");
        }

        municipalities = data.features.map(feature => {

            const properties = getMunicipalityProperties(feature);

            if (!properties.code || !properties.name || !feature.geometry) {
                throw new Error("Se encontró un municipio con datos incompletos.");
            }

            return {
                ...properties,
                feature
            };

        });

        const uniqueCodes = new Set(
            municipalities.map(item => item.code)
        );

        if (municipalities.length !== 125 || uniqueCodes.size !== 125) {
            throw new Error(
                "La cartografía no contiene exactamente 125 municipios únicos."
            );
        }

        municipalities.sort((a, b) =>
            a.name.localeCompare(b.name, "es")
        );

        geojsonLayer = L.geoJSON(data, {
            style: getFeatureStyle,

            onEachFeature: (feature, layer) => {

                const municipality = municipalities.find(
                    item => item.feature === feature
                );

                layer.on("click", () => {
                    if (municipality) {
                        selectMunicipality(municipality);
                    }
                });

            }

        }).addTo(map);

        puzzleGeoJSONData = data;

        const bounds = geojsonLayer.getBounds();

        if (bounds.isValid()) {
            map.fitBounds(bounds, {
                padding: [55, 55]
            });
        }

        updateStatistics();
        renderMunicipalityList();

        initializeStampCollection();
        renderStampCollection();

        document.getElementById("close-card")
            .addEventListener("click", () => {
                card.classList.add("hidden");
                selectedMunicipality = null;
                updateMapStyles();
                renderMunicipalityList();
            });

        visitButton.addEventListener("click", toggleVisit);
        document.getElementById("save-memory").addEventListener("click", saveMemory);

        document.getElementById("photo-input")
            .addEventListener("change", handlePhotoSelection);

        document.getElementById("photo-gallery")
            .addEventListener("click", handlePhotoDeletion);

        document.getElementById("photo-gallery")
            .addEventListener("keydown", event => {

                if (
                    event.target.classList.contains("photo-thumbnail") &&
                    (event.key === "Enter" || event.key === " ")
                ) {

                    event.preventDefault();

                    const index = Number(
                        event.target.dataset.photoIndex
                    );

                    openPhotoLightbox(index);

                }

            });

        searchInput.addEventListener("input", renderMunicipalityList);

        initializeFilters();

        console.info(
            "Atlas inicializado correctamente:",
            municipalities.length,
            "municipios."
        );

    } catch (error) {

        console.error(error);

        municipalityList.innerHTML =
            '<div class="empty-message">No fue posible cargar la cartografía. Comprueba que estás utilizando un servidor local.</div>';

        alert(
            "No fue posible cargar el atlas.\n\n" +
            error.message
        );

    }

}

initializeAtlas();