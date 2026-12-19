// ============================================================
// TERROUGE — Actualización automática a la última versión
// ============================================================
// Al publicar, GitHub Actions escribe el número de versión en
// <meta name="app-version"> y en version.json (ver .github/workflows/pages.yml).
// Si version.json dice otra cosa que la página abierta, hay una versión nueva:
//   - sin formularios abiertos → se recarga sola
//   - con un formulario abierto → aviso con botón "Actualizar" (no se pierde lo escrito)
// En local (server.js) la versión queda como __BUILD__ y no se hace nada.

const APP_VERSION = document.querySelector('meta[name="app-version"]')?.content || '__BUILD__';

function isLocalBuild() {
    return !APP_VERSION || APP_VERSION === '__BUILD__';
}

async function fetchPublishedVersion() {
    try {
        const res = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return null;
        const data = await res.json();
        return typeof data.v === 'string' ? data.v : null;
    } catch {
        return null; // sin internet: se vuelve a probar la próxima vez
    }
}

function reloadToVersion(version) {
    // Evita recargar en bucle si por algún motivo la versión nueva todavía no llegó
    if (sessionStorage.getItem('reloadedToVersion') === version) return;
    sessionStorage.setItem('reloadedToVersion', version);
    // Una URL distinta obliga al navegador a pedir la página nueva, sin usar la guardada
    const url = `${location.pathname}?v=${encodeURIComponent(version)}${location.hash}`;
    location.replace(url);
}

function showUpdateBanner(version) {
    if (document.getElementById('updateBanner')) return;
    const banner = document.createElement('div');
    banner.id = 'updateBanner';
    banner.className = 'update-banner';
    banner.setAttribute('role', 'status');
    banner.innerHTML = '<span>Hay una versión nueva de la app.</span>';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-sm btn-primary';
    btn.textContent = 'Actualizar';
    btn.addEventListener('click', () => {
        sessionStorage.removeItem('reloadedToVersion');
        reloadToVersion(version);
    });
    banner.appendChild(btn);
    document.body.appendChild(banner);
}

async function checkForUpdate() {
    if (isLocalBuild()) return;
    const published = await fetchPublishedVersion();
    if (!published || published === APP_VERSION) return;

    const formOpen = !!document.querySelector('.modal.open');
    if (formOpen) {
        showUpdateBanner(published);
    } else {
        reloadToVersion(published);
    }
}

// Al abrir la app y cada vez que se vuelve a ella (en el celular, al volver de otra app)
checkForUpdate();
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdate();
});

window.checkForUpdate = checkForUpdate;
