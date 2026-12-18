// ============================================================
// TERROUGE — Módulo de Stock & Productos
// ============================================================

async function loadProducts() {
    try {
        const { data, error } = await supabase.from('productos')
            .select('*, categorias(nombre)')
            .order('nombre');
        if (error) throw error;
        AppState.allProducts = data || [];

        // Cargar stock por ubicación
        if (window.loadStockUbicacion) {
            await window.loadStockUbicacion();
        }

        renderProducts();
    } catch (e) {
        console.error('Error al cargar productos:', e);
        showToast('Error al cargar productos', 'error');
    }
}

function renderProducts() {
    const searchInput = document.getElementById('productSearch');
    const catFilterInput = document.getElementById('productCategoryFilter');
    const ubicFilterInput = document.getElementById('productUbicacionFilter');

    const search = searchInput ? searchInput.value.toLowerCase() : '';
    const catFilter = catFilterInput ? catFilterInput.value : '';
    const ubicFilter = ubicFilterInput ? ubicFilterInput.value : '';

    let filtered = AppState.allProducts;
    if (search) filtered = filtered.filter(p => p.nombre.toLowerCase().includes(search));
    if (catFilter) filtered = filtered.filter(p => p.categoria_id === catFilter);
    if (ubicFilter) {
        // Filtrar productos que tengan stock > 0 en la ubicación seleccionada
        const productIdsInUbic = AppState.allStockUbicacion
            .filter(su => su.ubicacion_id === ubicFilter && su.cantidad > 0)
            .map(su => su.producto_id);
        filtered = filtered.filter(p => productIdsInUbic.includes(p.id));
    }

    const el = document.getElementById('productList');
    if (!el) return;

    if (filtered.length === 0) {
        el.innerHTML = '<div class="empty-state"><div class="empty-icon">📦</div><p>No hay productos. ¡Agregá el primero!</p></div>';
        return;
    }

    el.innerHTML = filtered.map(p => {
        let stockClass = '';
        if (p.stock_actual <= 0) stockClass = 'out';
        else if (p.stock_minimo > 0 && p.stock_actual <= p.stock_minimo) stockClass = 'low';

        const photoHtml = p.foto_url
            ? `<img src="${p.foto_url}" alt="${escapeHtml(p.nombre)}">`
            : '🕯️';

        // Badges de ubicación
        const ubicBadges = window.getStockUbicacionBadges ? window.getStockUbicacionBadges(p.id) : '';

        return `<div class="card product-card">
            <div class="product-photo">${photoHtml}</div>
            <div class="product-info">
                <div class="product-name">${escapeHtml(p.nombre)}</div>
                <div class="product-category">${escapeHtml(p.categorias?.nombre || 'Sin categoría')}</div>
                <div class="product-meta">
                    <span class="product-stock ${stockClass}">Stock: ${p.stock_actual}</span>
                    <span class="product-price">${formatMoney(p.precio_venta)}</span>
                </div>
                ${ubicBadges ? `<div class="product-ubicaciones">${ubicBadges}</div>` : ''}
            </div>
            <div class="product-actions">
                <button class="btn btn-icon btn-secondary" onclick="openProductModal('${p.id}')" title="Editar">✏️</button>
                <button class="btn btn-icon btn-danger" onclick="deleteProduct('${p.id}')" title="Borrar">🗑️</button>
            </div>
        </div>`;
    }).join('');
}

// Actualizar el select de ubicaciones en la barra de filtros de productos
function updateUbicacionFilter() {
    const filter = document.getElementById('productUbicacionFilter');
    if (!filter) return;
    const current = filter.value;
    filter.innerHTML = '<option value="">📍 Todos los lugares</option>' +
        (AppState.allUbicaciones || []).map(u => `<option value="${u.id}">📍 ${escapeHtml(u.nombre)}</option>`).join('');
    filter.value = current;
}

function openProductModal(id = null) {
    const prod = id ? AppState.allProducts.find(p => p.id === id) : null;
    document.getElementById('prodModalTitle').textContent = prod ? 'Editar producto' : 'Nuevo producto';
    document.getElementById('prodId').value = prod ? prod.id : '';
    document.getElementById('prodNombre').value = prod ? prod.nombre : '';
    if (window.updateCategorySelects) window.updateCategorySelects();
    document.getElementById('prodCategoria').value = prod ? (prod.categoria_id || '') : '';
    document.getElementById('prodPrecio').value = prod ? prod.precio_venta : '';
    document.getElementById('prodCosto').value = prod ? (prod.costo_produccion || '') : '';
    document.getElementById('prodStock').value = prod ? prod.stock_actual : 0;
    document.getElementById('prodStockMin').value = prod ? prod.stock_minimo : 0;
    document.getElementById('prodPhotoUrl').value = prod ? (prod.foto_url || '') : '';

    const preview = document.getElementById('prodPhotoPreview');
    if (prod && prod.foto_url) {
        preview.innerHTML = `<img src="${prod.foto_url}" alt="">`;
    } else {
        preview.innerHTML = '📷';
    }

    // El stock se puede corregir también al editar (piezas rotas, recuento, etc.).
    // Se guarda el valor original para calcular la diferencia.
    const stockInput = document.getElementById('prodStock');
    stockInput.disabled = false;
    stockInput.title = '';
    stockInput.dataset.original = prod ? String(prod.stock_actual) : '';
    const ajusteGroup = document.getElementById('prodAjusteGroup');
    if (ajusteGroup) ajusteGroup.style.display = 'none';
    const ajusteSelect = document.getElementById('prodAjusteUbicacion');
    if (ajusteSelect) ajusteSelect.innerHTML = '<option value="">Sin asignar</option>';

    // Selector de ubicación inicial (solo para producto nuevo)
    const ubicInicialGroup = document.getElementById('prodUbicacionInicialGroup');
    const ubicInicialSelect = document.getElementById('prodUbicacionInicial');
    if (ubicInicialGroup && ubicInicialSelect) {
        if (!prod) {
            ubicInicialGroup.style.display = 'block';
            if (window.getUbicacionOptionsHtml) {
                ubicInicialSelect.innerHTML = window.getUbicacionOptionsHtml('', true);
            }
            ubicInicialSelect.value = '';
        } else {
            ubicInicialGroup.style.display = 'none';
        }
    }

    // Mostrar resumen de stock por ubicación si está editando
    const ubicResumen = document.getElementById('prodUbicacionResumen');
    if (ubicResumen) {
        if (prod) {
            const resumen = window.getStockUbicacionResumen ? window.getStockUbicacionResumen(prod.id) : '';
            ubicResumen.innerHTML = resumen ? `<div class="form-hint" style="margin-top:8px">📍 ${resumen}</div>` : '';
            ubicResumen.style.display = resumen ? 'block' : 'none';
        } else {
            ubicResumen.innerHTML = '';
            ubicResumen.style.display = 'none';
        }
    }

    openModal('modalProducto');
    document.getElementById('prodNombre').focus();
}

// Al editar y cambiar el stock: mostrar en qué lugar se suma o se resta la diferencia
function onProdStockChange() {
    const stockInput = document.getElementById('prodStock');
    const group = document.getElementById('prodAjusteGroup');
    const label = document.getElementById('prodAjusteLabel');
    const select = document.getElementById('prodAjusteUbicacion');
    const hint = document.getElementById('prodAjusteHint');
    const prodId = document.getElementById('prodId').value;
    if (!stockInput || !group || !select) return;

    const original = stockInput.dataset.original;
    const nuevo = parseInt(stockInput.value, 10);
    const hayLugares = (AppState.allUbicaciones || []).length > 0;
    if (!prodId || original === '' || isNaN(nuevo) || !hayLugares) {
        group.style.display = 'none';
        return;
    }

    const diff = nuevo - parseInt(original, 10);
    if (diff === 0) {
        group.style.display = 'none';
        return;
    }

    group.style.display = 'block';
    const n = Math.abs(diff);
    const uds = `${n} unidad${n !== 1 ? 'es' : ''}`;
    if (label) label.textContent = diff > 0 ? `¿En qué lugar se suman las ${uds}?` : `¿De qué lugar se restan las ${uds}?`;

    // Opciones con lo que hay en cada lugar; se conserva la elección si ya había una
    const actual = select.value;
    const sinAsignar = window.getStockSinAsignar ? Math.max(0, window.getStockSinAsignar(prodId)) : 0;
    select.innerHTML = `<option value="">Sin asignar (hay ${sinAsignar})</option>` +
        (AppState.allUbicaciones || []).map(u => {
            const cant = window.getStockEnUbicacion ? window.getStockEnUbicacion(prodId, u.id) : 0;
            return `<option value="${u.id}">${escapeHtml(u.nombre)} (hay ${cant})</option>`;
        }).join('');
    select.value = actual;
    if (select.value !== actual) select.value = '';

    if (hint) {
        hint.textContent = diff > 0
            ? 'Por ejemplo, si encontraste piezas que no estaban cargadas.'
            : 'Por ejemplo, si se rompió una pieza o el recuento dio menos.';
    }
}

async function saveProduct(e) {
    e.preventDefault();
    const id = document.getElementById('prodId').value;
    const nombre = document.getElementById('prodNombre').value.trim();
    const categoria_id = document.getElementById('prodCategoria').value || null;
    const precio_venta = parseFloat(document.getElementById('prodPrecio').value) || 0;
    const costo_produccion = parseFloat(document.getElementById('prodCosto').value) || 0;
    const stock_actual = parseInt(document.getElementById('prodStock').value, 10) || 0;
    const stock_minimo = parseInt(document.getElementById('prodStockMin').value, 10) || 0;
    const ubicacionInicial = document.getElementById('prodUbicacionInicial')?.value || null;

    if (!nombre) return;
    if (precio_venta < 0 || costo_produccion < 0 || stock_actual < 0 || stock_minimo < 0) {
        showToast('Los valores numéricos no pueden ser negativos', 'warning');
        return;
    }

    // Ajuste de stock al editar: diferencia respecto de lo que había al abrir el formulario
    let ajuste = null;
    if (id) {
        const original = parseInt(document.getElementById('prodStock').dataset.original, 10);
        const diff = isNaN(original) ? 0 : stock_actual - original;
        if (diff !== 0) {
            const lugarId = document.getElementById('prodAjusteUbicacion')?.value || null;
            const hayLugares = (AppState.allUbicaciones || []).length > 0;
            if (lugarId) {
                const enLugar = window.getStockEnUbicacion ? window.getStockEnUbicacion(id, lugarId) : 0;
                const lugarNombre = AppState.allUbicaciones.find(u => u.id === lugarId)?.nombre || 'ese lugar';
                if (enLugar + diff < 0) {
                    showToast(`En ${lugarNombre} hay ${enLugar} unidades: no se pueden restar ${-diff}. Elegí otro lugar.`, 'warning', 6000);
                    return;
                }
                ajuste = { diff, lugarId, nuevaCantLugar: enLugar + diff };
            } else {
                if (hayLugares && diff < 0 && window.getStockSinAsignar) {
                    const sinAsignar = Math.max(0, window.getStockSinAsignar(id));
                    if (sinAsignar + diff < 0) {
                        showToast(`Sin asignar hay ${sinAsignar} unidades. Elegí de qué lugar se restan las ${-diff}.`, 'warning', 6000);
                        return;
                    }
                }
                ajuste = { diff, lugarId: null };
            }
        }
    }

    // Foto opcional
    let foto_url = document.getElementById('prodPhotoUrl').value || null;
    const fileInput = document.getElementById('prodPhotoFile');
    if (fileInput.files.length > 0) {
        try {
            foto_url = await uploadPhoto(fileInput.files[0]);
        } catch (err) {
            showToast('Error al subir la foto, pero el producto se guardará sin ella', 'warning');
        }
    }

    showSaving();
    try {
        const productData = { nombre, categoria_id, precio_venta, costo_produccion, stock_minimo, foto_url };
        if (id) {
            // Si cambió el stock, la diferencia se aplica sobre el valor actual de la base
            // (por si entró una venta desde otro dispositivo mientras se editaba)
            let stockAnterior = null;
            if (ajuste) {
                const { data: fresco, error: errFresco } = await supabase.from('productos')
                    .select('stock_actual').eq('id', id).single();
                if (errFresco) throw errFresco;
                stockAnterior = fresco.stock_actual;
                productData.stock_actual = Math.max(0, stockAnterior + ajuste.diff);
            }

            const { error } = await supabase.from('productos').update(productData).eq('id', id);
            if (error) throw error;

            if (ajuste && ajuste.lugarId) {
                const { error: errLugar } = await supabase.from('stock_ubicacion').upsert({
                    user_id: AppState.currentUser.id,
                    producto_id: id,
                    ubicacion_id: ajuste.lugarId,
                    cantidad: ajuste.nuevaCantLugar
                }, { onConflict: 'producto_id,ubicacion_id' });
                if (errLugar) {
                    // Volver el stock total a como estaba para que no quede desfasado
                    await supabase.from('productos').update({ stock_actual: stockAnterior }).eq('id', id);
                    throw errLugar;
                }
            }
        } else {
            productData.user_id = AppState.currentUser.id;
            productData.stock_actual = stock_actual;
            const { data: newProd, error } = await supabase.from('productos').insert(productData).select().single();
            if (error) throw error;

            // Si se seleccionó lugar inicial y stock_actual > 0, asignar a ese lugar
            if (ubicacionInicial && stock_actual > 0 && newProd) {
                const { error: ubicError } = await supabase.from('stock_ubicacion').insert({
                    user_id: AppState.currentUser.id,
                    producto_id: newProd.id,
                    ubicacion_id: ubicacionInicial,
                    cantidad: stock_actual
                });
                if (ubicError) {
                    console.error('Error al asignar el lugar inicial:', ubicError);
                    showToast('El producto se creó, pero no se pudo asignar el lugar. Usá "Mover stock" para ubicarlo.', 'warning', 6000);
                }
            }
        }
        showSaved();
        showToast(id ? 'Producto actualizado ✓' : 'Producto creado ✓', 'success');
        closeModal();
        fileInput.value = '';
        if (window.loadStockUbicacion) await window.loadStockUbicacion();
        await loadProducts();
    } catch (e) {
        showSaveError();
        showToast('Error al guardar el producto. Intentá de nuevo.', 'error');
        console.error(e);
    }
}

// Cuenta lo que impide borrar un producto: ventas (activas / anuladas) y producción.
// Las ventas anuladas no se ven fácil en la pantalla de Ventas, y Ventas filtra por fecha.
async function getProductHistory(id) {
    const [activas, anuladas, produccion] = await Promise.all([
        supabase.from('ventas').select('fecha', { count: 'exact' }).eq('producto_id', id).eq('anulada', false)
            .order('fecha', { ascending: false }).limit(1),
        supabase.from('ventas').select('id', { count: 'exact', head: true }).eq('producto_id', id).eq('anulada', true),
        supabase.from('produccion').select('id', { count: 'exact', head: true }).eq('producto_id', id)
    ]);
    const err = activas.error || anuladas.error || produccion.error;
    if (err) throw err;
    return {
        ventasActivas: activas.count || 0,
        ultimaVenta: activas.data?.[0]?.fecha || null,
        ventasAnuladas: anuladas.count || 0,
        produccion: produccion.count || 0
    };
}

async function deleteProduct(id) {
    const prod = AppState.allProducts.find(p => p.id === id);
    if (!prod) return;

    let hist;
    try {
        hist = await getProductHistory(id);
    } catch (e) {
        console.error('Error al revisar el historial del producto:', e);
        showToast('No se pudo revisar el historial del producto. Intentá de nuevo.', 'error');
        return;
    }

    // Con ventas reales no se borra: se perderían de los reportes
    if (hist.ventasActivas > 0) {
        const n = hist.ventasActivas;
        showToast(
            `No se puede borrar "${prod.nombre}": tiene ${n} venta${n !== 1 ? 's' : ''} registrada${n !== 1 ? 's' : ''} (la última del ${formatDate(hist.ultimaVenta)}). ` +
            'Si fue una prueba, buscala en Ventas cambiando las fechas del filtro y anulala; después vas a poder borrar el producto.',
            'warning', 9000
        );
        return;
    }

    let msg = `¿Estás segura de borrar "${prod.nombre}"? Esta acción no se puede deshacer.`;
    const extras = [];
    if (hist.ventasAnuladas > 0) extras.push(`${hist.ventasAnuladas} venta${hist.ventasAnuladas !== 1 ? 's' : ''} anulada${hist.ventasAnuladas !== 1 ? 's' : ''}`);
    if (hist.produccion > 0) extras.push(`${hist.produccion} registro${hist.produccion !== 1 ? 's' : ''} de producción`);
    if (extras.length > 0) {
        msg = `"${prod.nombre}" tiene ${extras.join(' y ')}. Si lo borrás, también se borran esos registros. Esta acción no se puede deshacer. ¿Borrarlo igual?`;
    }

    const ok = await showConfirm(msg, 'Sí, borrar');
    if (!ok) return;

    showSaving();
    try {
        // Primero el historial que lo bloquea (solo anuladas: las activas ya se descartaron arriba)
        if (hist.ventasAnuladas > 0) {
            const { error } = await supabase.from('ventas').delete().eq('producto_id', id).eq('anulada', true);
            if (error) throw error;
        }
        if (hist.produccion > 0) {
            const { error } = await supabase.from('produccion').delete().eq('producto_id', id);
            if (error) throw error;
        }

        const { error } = await supabase.from('productos').delete().eq('id', id);
        if (error) {
            if (error.code === '23503' || error.message?.includes('violates foreign key')) {
                showToast('No se puede borrar porque todavía tiene ventas o producción registrada. Revisá en Ventas con otro rango de fechas.', 'warning', 6000);
                showSaveError();
                return;
            }
            throw error;
        }
        showSaved();
        showToast('Producto eliminado ✓', 'success');
        await loadProducts();
    } catch (e) {
        showSaveError();
        showToast('Error al borrar el producto', 'error');
    }
}

// Compresión de fotos en el navegador
async function compressImage(file, maxWidth = 400, quality = 0.7) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const reader = new FileReader();
        reader.onerror = reject;
        reader.onload = (e) => {
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let w = img.width;
                let h = img.height;
                if (w > maxWidth) {
                    h = (h * maxWidth) / w;
                    w = maxWidth;
                }
                canvas.width = w;
                canvas.height = h;
                canvas.getContext('2d').drawImage(img, 0, 0, w, h);
                canvas.toBlob(blob => resolve(blob), 'image/jpeg', quality);
            };
            img.onerror = reject;
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}

async function uploadPhoto(file) {
    const blob = await compressImage(file);
    const fileName = `${AppState.currentUser.id}/${Date.now()}.jpg`;
    const { error } = await supabase.storage.from('product-photos').upload(fileName, blob, { contentType: 'image/jpeg' });
    if (error) throw error;
    const { data: urlData } = supabase.storage.from('product-photos').getPublicUrl(fileName);
    return urlData.publicUrl;
}

function previewPhoto(input) {
    if (input.files && input.files[0]) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const preview = document.getElementById('prodPhotoPreview');
            if (preview) preview.innerHTML = `<img src="${e.target.result}" alt="">`;
        };
        reader.readAsDataURL(input.files[0]);
    }
}

// Exportar globalmente
window.loadProducts = loadProducts;
window.renderProducts = renderProducts;
window.updateUbicacionFilter = updateUbicacionFilter;
window.openProductModal = openProductModal;
window.saveProduct = saveProduct;
window.onProdStockChange = onProdStockChange;
window.deleteProduct = deleteProduct;
window.compressImage = compressImage;
window.uploadPhoto = uploadPhoto;
window.previewPhoto = previewPhoto;

