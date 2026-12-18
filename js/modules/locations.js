// ============================================================
// TERROUGE — Módulo de Ubicaciones & Stock por Lugar
// ============================================================

let ubicacionesTableMissing = false;

async function loadUbicaciones() {
    try {
        const { data, error } = await supabase.from('ubicaciones').select('*').order('nombre');
        if (error) {
            if (error.code === 'PGRST205' || error.message?.includes('ubicaciones')) {
                ubicacionesTableMissing = true;
            }
            throw error;
        }
        ubicacionesTableMissing = false;
        AppState.allUbicaciones = data || [];
        if (window.updateUbicacionFilter) {
            window.updateUbicacionFilter();
        }
    } catch (e) {
        console.error('Error al cargar ubicaciones:', e);
    }
}

async function loadStockUbicacion() {
    try {
        const { data, error } = await supabase.from('stock_ubicacion')
            .select('*, ubicaciones(nombre)')
            .order('ubicacion_id');
        if (error) throw error;
        AppState.allStockUbicacion = data || [];
    } catch (e) {
        console.error('Error al cargar stock por ubicación:', e);
    }
}

// Asegurar que existan las ubicaciones por defecto: Casona y La Unidad
async function ensureDefaultUbicaciones() {
    if (!AppState.currentUser) return;
    try {
        const { data, error } = await supabase.from('ubicaciones').select('id').limit(1);
        if (error) {
            if (error.code === 'PGRST205' || error.message?.includes('ubicaciones')) {
                ubicacionesTableMissing = true;
            }
            return;
        }
        if (!data || data.length === 0) {
            const defaults = [
                { nombre: 'Casona', user_id: AppState.currentUser.id },
                { nombre: 'La Unidad', user_id: AppState.currentUser.id }
            ];
            await supabase.from('ubicaciones').insert(defaults);
        }
        await loadUbicaciones();
        await loadStockUbicacion();
    } catch (e) {
        console.error('Error al inicializar ubicaciones por defecto:', e);
    }
}

// Obtener stock de un producto en una ubicación específica
function getStockEnUbicacion(productoId, ubicacionId) {
    const entry = (AppState.allStockUbicacion || []).find(
        su => su.producto_id === productoId && su.ubicacion_id === ubicacionId
    );
    return entry ? entry.cantidad : 0;
}

// ID especial para el stock que no está asignado a ningún lugar
const SIN_ASIGNAR = '__sin_asignar__';

// Stock total del producto que no está repartido en ningún lugar
// (productos anteriores a las ubicaciones, ventas/producción sin lugar, etc.)
function getStockSinAsignar(productoId) {
    const prod = (AppState.allProducts || []).find(p => p.id === productoId);
    if (!prod) return 0;
    const asignado = (AppState.allStockUbicacion || [])
        .filter(su => su.producto_id === productoId)
        .reduce((s, su) => s + su.cantidad, 0);
    return (prod.stock_actual || 0) - asignado;
}

function getUbicacionNombre(su) {
    const ubic = (AppState.allUbicaciones || []).find(u => u.id === su.ubicacion_id);
    return ubic ? ubic.nombre : (su.ubicaciones?.nombre || 'Lugar');
}

// Entradas a mostrar: todo lo distinto de 0 (los negativos se muestran para detectar desfasajes)
function getStockEntriesVisibles(productoId) {
    return (AppState.allStockUbicacion || []).filter(su => su.producto_id === productoId && su.cantidad !== 0);
}

// Obtener texto resumen de stock por ubicación para un producto
function getStockUbicacionResumen(productoId) {
    const partes = getStockEntriesVisibles(productoId).map(su => `${getUbicacionNombre(su)}: ${su.cantidad}`);
    const sinAsignar = getStockSinAsignar(productoId);
    if (hayUbicaciones() && sinAsignar > 0) partes.push(`Sin asignar: ${sinAsignar}`);
    return partes.join(' · ');
}

function hayUbicaciones() {
    return (AppState.allUbicaciones || []).length > 0;
}

// Generar HTML de badges de ubicación para un producto
function getStockUbicacionBadges(productoId) {
    const entries = getStockEntriesVisibles(productoId);
    const badges = entries.map(su => {
        const nombre = escapeHtml(getUbicacionNombre(su));
        const neg = su.cantidad < 0 ? ' badge-negativo' : '';
        const title = su.cantidad < 0 ? `${nombre}: ${su.cantidad} uds (se vendió más de lo registrado en este lugar)` : `${nombre}: ${su.cantidad} uds`;
        return `<span class="badge badge-ubicacion${neg}" title="${title}">📍 ${nombre}: ${su.cantidad}</span>`;
    });
    const sinAsignar = getStockSinAsignar(productoId);
    if (hayUbicaciones() && sinAsignar > 0) {
        badges.push(`<span class="badge badge-ubicacion badge-sin-asignar" title="Unidades que todavía no están en ningún lugar">Sin asignar: ${sinAsignar}</span>`);
    }
    return badges.join(' ');
}

// Generar opciones HTML de ubicaciones para un select
function getUbicacionOptionsHtml(selectedId, includeEmpty = true) {
    let html = includeEmpty ? '<option value="">Sin ubicación</option>' : '';
    (AppState.allUbicaciones || []).forEach(u => {
        const sel = u.id === selectedId ? 'selected' : '';
        html += `<option value="${u.id}" ${sel}>${escapeHtml(u.nombre)}</option>`;
    });
    return html;
}

// Renderizar la lista de ubicaciones en la pestaña de ubicaciones
function renderUbicaciones() {
    const el = document.getElementById('ubicacionList');
    if (!el) return;

    if (ubicacionesTableMissing) {
        el.innerHTML = `
        <div class="alert-banner alert-warning" style="margin-bottom:16px;text-align:left">
            <span class="alert-icon">⚠️</span>
            <div>
                <strong>Paso requerido en Supabase:</strong><br>
                Todavía no se crearon las tablas de ubicaciones en la base de datos.<br>
                Copiá y pegá el contenido de <code>crear_ubicaciones.sql</code> en el <strong>SQL Editor</strong> de Supabase y hacé clic en <strong>Run</strong>.
            </div>
        </div>
        <div class="empty-state"><div class="empty-icon">📍</div><p>Esperando la creación de tablas en Supabase...</p></div>`;
        return;
    }

    if (!AppState.allUbicaciones || AppState.allUbicaciones.length === 0) {
        el.innerHTML = '<div class="empty-state"><div class="empty-icon">📍</div><p>No hay lugares todavía. Podés crear Casona y La Unidad.</p></div>';
        return;
    }

    el.innerHTML = AppState.allUbicaciones.map(u => {
        const stockEntries = (AppState.allStockUbicacion || []).filter(su => su.ubicacion_id === u.id && su.cantidad > 0);
        const totalUnidades = stockEntries.reduce((s, su) => s + su.cantidad, 0);
        const totalProductos = stockEntries.length;

        return `<div class="card ubicacion-item">
            <div class="ubicacion-info">
                <div class="ubicacion-name">📍 ${escapeHtml(u.nombre)}</div>
                <div class="ubicacion-meta">${totalProductos} producto${totalProductos !== 1 ? 's' : ''} · ${totalUnidades} unidad${totalUnidades !== 1 ? 'es' : ''} en stock</div>
            </div>
            <div class="product-actions">
                <button class="btn btn-icon btn-secondary" onclick="openUbicacionModal('${u.id}')" title="Editar nombre">✏️</button>
                <button class="btn btn-icon btn-danger" onclick="deleteUbicacion('${u.id}')" title="Borrar">🗑️</button>
            </div>
        </div>`;
    }).join('');
}

function openUbicacionModal(id = null) {
    const ubic = id ? AppState.allUbicaciones.find(u => u.id === id) : null;
    document.getElementById('ubicModalTitle').textContent = ubic ? 'Editar lugar' : 'Nuevo lugar';
    document.getElementById('ubicId').value = ubic ? ubic.id : '';
    document.getElementById('ubicNombre').value = ubic ? ubic.nombre : '';
    openModal('modalUbicacion');
    document.getElementById('ubicNombre').focus();
}

async function saveUbicacion(e) {
    e.preventDefault();
    const id = document.getElementById('ubicId').value;
    const nombre = document.getElementById('ubicNombre').value.trim();
    if (!nombre) return;

    showSaving();
    try {
        if (id) {
            const { error } = await supabase.from('ubicaciones').update({ nombre }).eq('id', id);
            if (error) throw error;
        } else {
            const { error } = await supabase.from('ubicaciones').insert({ nombre, user_id: AppState.currentUser.id });
            if (error) throw error;
        }
        ubicacionesTableMissing = false;
        showSaved();
        showToast(id ? 'Lugar actualizado ✓' : 'Lugar creado ✓', 'success');
        closeModal();
        await loadUbicaciones();
        renderUbicaciones();
        if (window.renderProducts) window.renderProducts();
    } catch (e) {
        showSaveError();
        if (e.code === 'PGRST205' || e.message?.includes('ubicaciones')) {
            showToast('Falta ejecutar crear_ubicaciones.sql en el SQL Editor de Supabase', 'error', 8000);
            ubicacionesTableMissing = true;
            renderUbicaciones();
        } else {
            showToast('Error al guardar el lugar. Intentá de nuevo.', 'error');
        }
        console.error(e);
    }
}

async function deleteUbicacion(id) {
    const ubic = AppState.allUbicaciones.find(u => u.id === id);
    if (!ubic) return;

    const stockEntries = (AppState.allStockUbicacion || []).filter(su => su.ubicacion_id === id && su.cantidad > 0);
    let msg = `¿Estás segura de borrar el lugar "${ubic.nombre}"?`;
    if (stockEntries.length > 0) {
        msg += ` Tiene ${stockEntries.length} producto(s) con stock asignado.`;
    }

    const ok = await showConfirm(msg, 'Sí, borrar');
    if (!ok) return;

    showSaving();
    try {
        await supabase.from('stock_ubicacion').delete().eq('ubicacion_id', id);
        const { error } = await supabase.from('ubicaciones').delete().eq('id', id);
        if (error) throw error;
        showSaved();
        showToast('Lugar eliminado ✓', 'success');
        await loadUbicaciones();
        await loadStockUbicacion();
        renderUbicaciones();
        if (window.renderProducts) window.renderProducts();
    } catch (e) {
        showSaveError();
        showToast('Error al borrar el lugar', 'error');
        console.error(e);
    }
}

// ============================================================
// TRANSFERENCIAS / MOVER STOCK ENTRE LUGARES
// ============================================================

function openTransferModal(selectedProdId = null) {
    if (!AppState.allUbicaciones || AppState.allUbicaciones.length < 2) {
        showToast('Necesitás al menos 2 lugares para mover stock', 'warning');
        return;
    }

    const prodSelect = document.getElementById('transProducto');
    if (!prodSelect) return;

    let html = '<option value="">Elegí un producto</option>';
    (AppState.allProducts || []).forEach(p => {
        const isSel = p.id === selectedProdId ? 'selected' : '';
        html += `<option value="${p.id}" ${isSel}>${escapeHtml(p.nombre)} (Stock total: ${p.stock_actual})</option>`;
    });
    prodSelect.innerHTML = html;

    onTransferProductChange();
    openModal('modalTransfer');
}

function onTransferProductChange() {
    const prodId = document.getElementById('transProducto')?.value;
    const hintEl = document.getElementById('transStockHint');
    const origenSelect = document.getElementById('transOrigen');
    const destinoSelect = document.getElementById('transDestino');
    const cantInput = document.getElementById('transCantidad');

    if (!prodId) {
        if (hintEl) hintEl.textContent = '';
        if (origenSelect) origenSelect.innerHTML = '<option value="">Elegí lugar de origen</option>';
        if (destinoSelect) destinoSelect.innerHTML = '<option value="">Elegí lugar de destino</option>';
        return;
    }

    const resumen = getStockUbicacionResumen(prodId);
    if (hintEl) {
        hintEl.textContent = resumen ? `Stock actual por lugar: ${resumen}` : 'No tiene stock registrado en ningún lugar.';
    }

    // Orígenes posibles: lugares con stock > 0, más el stock sin asignar (si hay)
    const entries = (AppState.allStockUbicacion || []).filter(su => su.producto_id === prodId && su.cantidad > 0);
    const sinAsignar = getStockSinAsignar(prodId);

    let origenHtml = '<option value="">Elegí lugar de origen</option>';
    let cantOrigenes = 0;
    if (sinAsignar > 0) {
        origenHtml += `<option value="${SIN_ASIGNAR}" data-stock="${sinAsignar}">📦 Sin asignar (${sinAsignar} uds)</option>`;
        cantOrigenes++;
    }
    entries.forEach(su => {
        const u = AppState.allUbicaciones.find(x => x.id === su.ubicacion_id);
        if (u) {
            origenHtml += `<option value="${u.id}" data-stock="${su.cantidad}">📍 ${escapeHtml(u.nombre)} (${su.cantidad} uds)</option>`;
            cantOrigenes++;
        }
    });
    if (cantOrigenes === 0) {
        origenHtml = '<option value="">No hay stock para mover</option>';
        if (hintEl) hintEl.textContent = 'Este producto no tiene stock disponible para mover.';
    }
    if (origenSelect) origenSelect.innerHTML = origenHtml;

    // Destino: todos los lugares
    let destHtml = '<option value="">Elegí lugar de destino</option>';
    AppState.allUbicaciones.forEach(u => {
        destHtml += `<option value="${u.id}">📍 ${escapeHtml(u.nombre)}</option>`;
    });
    if (destinoSelect) destinoSelect.innerHTML = destHtml;

    // Preseleccionar primer origen si hay uno
    if (cantOrigenes > 0 && origenSelect && origenSelect.options.length > 1) {
        origenSelect.selectedIndex = 1;
        onTransferOriginChange();
    }
}

function onTransferOriginChange() {
    const origenSelect = document.getElementById('transOrigen');
    const destinoSelect = document.getElementById('transDestino');
    const cantInput = document.getElementById('transCantidad');
    const hintEl = document.getElementById('transStockHint');

    if (!origenSelect || !destinoSelect) return;

    const origenId = origenSelect.value;
    const opt = origenSelect.options[origenSelect.selectedIndex];
    const stockOrigen = opt ? parseInt(opt.getAttribute('data-stock'), 10) || 0 : 0;

    if (cantInput) {
        cantInput.max = stockOrigen > 0 ? stockOrigen : 1;
        if (stockOrigen > 0 && parseInt(cantInput.value, 10) > stockOrigen) {
            cantInput.value = stockOrigen;
        }
    }

    // Auto-seleccionar el otro lugar en destino si hay 2 lugares
    if (AppState.allUbicaciones.length === 2 && origenId && origenId !== SIN_ASIGNAR) {
        const otro = AppState.allUbicaciones.find(u => u.id !== origenId);
        if (otro) destinoSelect.value = otro.id;
    }
}

async function saveTransfer(e) {
    e.preventDefault();
    const prodId = document.getElementById('transProducto')?.value;
    const origenId = document.getElementById('transOrigen')?.value;
    const destinoId = document.getElementById('transDestino')?.value;
    const cantidad = parseInt(document.getElementById('transCantidad')?.value, 10) || 0;

    if (!prodId || !origenId || !destinoId) {
        showToast('Elegí el producto, origen y destino', 'warning');
        return;
    }
    if (origenId === destinoId) {
        showToast('El origen y el destino no pueden ser el mismo lugar', 'warning');
        return;
    }
    if (cantidad <= 0) {
        showToast('La cantidad debe ser mayor a 0', 'warning');
        return;
    }

    const desdeSinAsignar = origenId === SIN_ASIGNAR;
    const origenName = desdeSinAsignar ? 'Sin asignar' : (AppState.allUbicaciones.find(u => u.id === origenId)?.nombre || 'Origen');
    const destinoName = AppState.allUbicaciones.find(u => u.id === destinoId)?.nombre || 'Destino';
    const prod = AppState.allProducts.find(p => p.id === prodId);

    // No se puede mover más de lo que hay: evita crear stock de la nada
    const stockEnOrigen = desdeSinAsignar ? getStockSinAsignar(prodId) : getStockEnUbicacion(prodId, origenId);
    if (stockEnOrigen < cantidad) {
        const dondeOrigen = desdeSinAsignar ? 'sin asignar' : `en ${origenName}`;
        showToast(`Hay solo ${Math.max(0, stockEnOrigen)} unidades de "${prod?.nombre || 'este producto'}" ${dondeOrigen}. No se puede mover ${cantidad}.`, 'warning', 5000);
        return;
    }

    const upsertStock = (ubicacionId, nuevaCantidad) => supabase.from('stock_ubicacion')
        .upsert({
            user_id: AppState.currentUser.id,
            producto_id: prodId,
            ubicacion_id: ubicacionId,
            cantidad: nuevaCantidad
        }, { onConflict: 'producto_id,ubicacion_id' });

    showSaving();
    try {
        // 1. Restar de origen (si viene de "Sin asignar" no hay fila que restar:
        //    al sumar al destino, el stock sin asignar baja solo)
        if (!desdeSinAsignar) {
            const { error: errOrigen } = await upsertStock(origenId, stockEnOrigen - cantidad);
            if (errOrigen) throw errOrigen;
        }

        // 2. Sumar a destino; si falla, devolver el origen a como estaba
        const stockEnDestino = getStockEnUbicacion(prodId, destinoId);
        const { error: errDestino } = await upsertStock(destinoId, stockEnDestino + cantidad);
        if (errDestino) {
            if (!desdeSinAsignar) {
                const { error: errRevert } = await upsertStock(origenId, stockEnOrigen);
                if (errRevert) console.error('No se pudo revertir el origen:', errRevert);
            }
            throw errDestino;
        }

        showSaved();
        showToast(`¡Movido! ${cantidad} unidades pasaron de ${origenName} a ${destinoName} ✓`, 'success');
        closeModal();

        await loadStockUbicacion();
        if (window.renderProducts) window.renderProducts();
        renderUbicaciones();
    } catch (e) {
        showSaveError();
        showToast('Error al mover el stock. Intentá de nuevo.', 'error');
        console.error(e);
    }
}

// Exportar globalmente
window.loadUbicaciones = loadUbicaciones;
window.loadStockUbicacion = loadStockUbicacion;
window.ensureDefaultUbicaciones = ensureDefaultUbicaciones;
window.getStockEnUbicacion = getStockEnUbicacion;
window.getStockSinAsignar = getStockSinAsignar;
window.getStockUbicacionResumen = getStockUbicacionResumen;
window.getStockUbicacionBadges = getStockUbicacionBadges;
window.getUbicacionOptionsHtml = getUbicacionOptionsHtml;
window.renderUbicaciones = renderUbicaciones;
window.openUbicacionModal = openUbicacionModal;
window.saveUbicacion = saveUbicacion;
window.deleteUbicacion = deleteUbicacion;
window.openTransferModal = openTransferModal;
window.onTransferProductChange = onTransferProductChange;
window.onTransferOriginChange = onTransferOriginChange;
window.saveTransfer = saveTransfer;
