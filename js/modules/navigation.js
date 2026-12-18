// ============================================================
// TERROUGE — Módulo de Navegación & Tabs
// ============================================================

function navigateTo(page) {
    const pages = {
        dashboard: 'pageDashboard',
        stock: 'pageStock',
        ventas: 'pageVentas',
        produccion: 'pageProduccion',
        reportes: 'pageReportes'
    };

    const targetPageId = pages[page];
    if (!targetPageId) return;

    // Cambiar vista activa
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const targetEl = document.getElementById(targetPageId);
    if (targetEl) targetEl.classList.add('active');

    // Cambiar botón activo en la barra de navegación
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    const activeBtn = document.querySelector(`.nav-btn[data-page="${page}"]`);
    if (activeBtn) activeBtn.classList.add('active');

    // Cargar datos según la pestaña seleccionada
    if (page === 'dashboard' && window.loadDashboard) window.loadDashboard();
    if (page === 'stock') {
        if (window.loadProducts) window.loadProducts();
        if (window.loadCategories) window.loadCategories();
        if (window.loadUbicaciones) window.loadUbicaciones();
        if (window.loadStockUbicacion) window.loadStockUbicacion();
    }
    if (page === 'ventas' && window.loadSales) window.loadSales();
    if (page === 'produccion' && window.loadProductionHistory) window.loadProductionHistory();
    if (page === 'reportes' && window.loadReport) window.loadReport();

    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function switchStockTab(tab) {
    const btns = document.querySelectorAll('#pageStock .tab-btn');
    btns.forEach(b => b.classList.remove('active'));

    const prodContainer = document.getElementById('stockProductos');
    const catContainer = document.getElementById('stockCategorias');
    const ubicContainer = document.getElementById('stockUbicaciones');

    if (prodContainer) prodContainer.style.display = 'none';
    if (catContainer) catContainer.style.display = 'none';
    if (ubicContainer) ubicContainer.style.display = 'none';

    if (tab === 'productos') {
        if (btns[0]) btns[0].classList.add('active');
        if (prodContainer) prodContainer.style.display = 'block';
        if (window.renderProducts) window.renderProducts();
    } else if (tab === 'categorias') {
        if (btns[1]) btns[1].classList.add('active');
        if (catContainer) catContainer.style.display = 'block';
        if (window.renderCategories) window.renderCategories();
    } else if (tab === 'ubicaciones') {
        if (btns[2]) btns[2].classList.add('active');
        if (ubicContainer) ubicContainer.style.display = 'block';
        if (window.renderUbicaciones) window.renderUbicaciones();
    }
}

// Exportar globalmente
window.navigateTo = navigateTo;
window.switchStockTab = switchStockTab;
