let catalogoBruto = [];
let productosAgrupados = [];

// =================================================================
// 1. CARGA Y AGRUPACIÓN DEL CATÁLOGO
// =================================================================

async function cargarMerch() {
    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`${API_URL}/merch/productos`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('Error al cargar el inventario');
        
        catalogoBruto = await response.json();
        agruparProductos();
        renderizarInventario();
        renderizarPOS();
    } catch (error) { console.error(error); }
}

function agruparProductos() {
    const mapa = {};
    productosAgrupados = [];

    catalogoBruto.forEach(prod => {
        const talla = prod.talla_color.toUpperCase();
        if (talla === 'XXL') return;

        if (!mapa[prod.nombre]) {
            const nombreImagen = prod.nombre.replace(/\s+/g, '') + '.png';

            mapa[prod.nombre] = {
                nombre: prod.nombre,
                precio_actual: prod.precio_actual,
                imagen: `img/${nombreImagen}`, 
                total_stock: 0,
                tallas: { S: null, M: null, L: null, XL: null }
            };
            productosAgrupados.push(mapa[prod.nombre]);
        }
        mapa[prod.nombre].tallas[talla] = prod;
        mapa[prod.nombre].total_stock += prod.stock_disponible;
    });
}

// =================================================================
// 2. RENDERIZADO DE INVENTARIO Y POS
// =================================================================

function renderizarInventario() {
    const grid = document.getElementById('inventario-grid');
    if (!grid) return;
    grid.innerHTML = '';

    productosAgrupados.forEach(p => {
        const refProd = p.tallas['S'] || p.tallas['M'] || p.tallas['L'] || p.tallas['XL'];
        const tipoStr = refProd && refProd.tipo ? refProd.tipo : 'Playera';
        const costoStr = refProd && refProd.precio_compra ? parseFloat(refProd.precio_compra).toFixed(2) : '0.00';

        const div = document.createElement('div');
        div.className = 'merch-card';
        div.innerHTML = `
            <div class="merch-img-container">
                <span class="merch-type-badge">${tipoStr}</span>
                <span class="merch-total-badge" style="top: 15px; right: 15px; font-size: 0.85rem; padding: 6px 14px;">${p.total_stock} pzas</span>
                <img src="${p.imagen}" class="merch-img" alt="${p.nombre}" onerror="this.src='img/RocamarLogo.png'">
            </div>
            <div class="merch-info">
                <div class="merch-title-row">
                    <span class="merch-name">${p.nombre}</span>
                    <div style="text-align: right;">
                        <div class="merch-price">$${parseFloat(p.precio_actual).toFixed(0)}</div>
                        <div class="merch-cost">Costo: $${costoStr}</div>
                    </div>
                </div>
                <div class="size-grid">
                    ${['S','M','L','XL'].map(t => {
                        const tData = p.tallas[t];
                        const stock = tData ? tData.stock_disponible : 0;
                        const stockClass = stock === 0 ? 'out' : '';
                        return `<div class="size-box ${stockClass}"><span>${t}</span><b>${stock}</b></div>`;
                    }).join('')}
                </div>
                <div class="merch-actions">
                    <button class="btn-secondary" onclick="abrirModalEditarDiseno('${p.nombre}', '${tipoStr}', ${p.precio_actual}, ${costoStr})">⚙️ Ajustes</button>
                    <button class="btn-card primary" onclick="abrirModalStock('${p.nombre}')">Editar Stock</button>
                </div>
            </div>
        `;
        grid.appendChild(div);
    });
}

function renderizarPOS() {
    const grid = document.getElementById('pos-grid');
    if (!grid) return;
    grid.innerHTML = '';

    productosAgrupados.forEach(p => {
        if(p.total_stock === 0) return; 

        const div = document.createElement('div');
        div.className = 'merch-card';
        div.innerHTML = `
            <div class="merch-img-container">
                <span class="merch-total-badge">${p.total_stock} pzas</span>
                <img src="${p.imagen}" class="merch-img" alt="${p.nombre}" onerror="this.src='img/RocamarLogo.png'">
            </div>
            <div class="merch-info">
                <div class="merch-title-row">
                    <span class="merch-name">${p.nombre}</span>
                    <span class="merch-price">$${parseFloat(p.precio_actual).toFixed(0)}</span>
                </div>
                <div class="size-grid">
                    ${['S','M','L','XL'].map(t => {
                        const tData = p.tallas[t];
                        const stock = tData ? tData.stock_disponible : 0;
                        const isDisabled = stock === 0 ? 'disabled' : '';
                        const onClick = tData && stock > 0 ? `onclick="prepararVentaFila(${tData.id}, '${p.nombre}', '${t}', ${p.precio_actual},${stock})"` : '';
                        
                        return `<button class="size-box" ${isDisabled}${onClick}>
                                    <span>${t}</span><b>${stock}</b>
                                </button>`;
                    }).join('')}
                </div>
            </div>
        `;
        grid.appendChild(div);
    });
}

// =================================================================
// 3. SESIONES DE STAND (PUNTO DE VENTA)
// =================================================================

let standActivo = null;
let ventasStand = [];

window.iniciarStand = function() {
    const nombre = document.getElementById('nombre-stand').value.trim();
    if(!nombre) return alert('Ingresa un nombre para el stand.');
    
    standActivo = nombre;
    ventasStand = [];
    
    document.getElementById('pos-status-text').innerHTML = `Stand Activo: <strong style="color: var(--primary);">${nombre}</strong>`;
    
    document.getElementById('btn-toggle-stand').classList.remove('hidden');
    document.getElementById('pos-setup').classList.add('hidden');
    document.getElementById('pos-active').classList.remove('hidden');
    
    actualizarResumenStand();
}

window.prepararVentaFila = function(id, nombre, talla, precio, stockMax) {
    if(!standActivo) return alert('Debes iniciar una sesión de stand primero.');
    
    document.getElementById('fila-producto-nombre').textContent = nombre;
    document.getElementById('fila-producto-talla').textContent = talla;
    document.getElementById('fila-id-producto').value = id;
    document.getElementById('fila-precio').value = precio;
    
    const inputCant = document.getElementById('fila-cantidad');
    inputCant.max = stockMax;
    inputCant.value = 1;
    
    document.getElementById('form-venta-fila').reset();
    document.getElementById('fila-metodo-container').classList.remove('hidden'); 
    document.getElementById('modal-venta-fila').classList.remove('hidden');
}

window.cerrarModalVentaFila = () => document.getElementById('modal-venta-fila').classList.add('hidden');

document.getElementById('fila-pago').addEventListener('change', (e) => {
    const metodoContainer = document.getElementById('fila-metodo-container');
    if (e.target.value === 'No') {
        metodoContainer.classList.add('hidden');
        document.getElementById('fila-metodo').value = ''; 
    } else {
        metodoContainer.classList.remove('hidden');
        document.getElementById('fila-metodo').value = 'efectivo'; 
    }
});

document.getElementById('form-venta-fila').addEventListener('submit', (e) => {
    e.preventDefault();
    
    const id = parseInt(document.getElementById('fila-id-producto').value);
    const nombre = document.getElementById('fila-producto-nombre').textContent;
    const talla = document.getElementById('fila-producto-talla').textContent;
    const precio = parseFloat(document.getElementById('fila-precio').value);
    const cant = parseInt(document.getElementById('fila-cantidad').value);
    const pago = document.getElementById('fila-pago').value;
    const nota = document.getElementById('fila-nota').value.trim();
    
    const metodo = pago === 'Sí' ? document.getElementById('fila-metodo').value : 'Pendiente';
    
    const prodRef = catalogoBruto.find(p => p.id === id);
    if(cant > prodRef.stock_disponible) return alert('No hay stock suficiente para esta venta.');

    ventasStand.push({
        producto_id: id, nombre, talla, precio_unitario: precio,
        cantidad: cant, metodo_pago: metodo, pago, nota
    });

    prodRef.stock_disponible -= cant; 
    
    cerrarModalVentaFila();
    agruparProductos();
    renderizarPOS();
    actualizarResumenStand();
});

window.eliminarFilaStand = function(index) {
    const venta = ventasStand[index];
    const prodRef = catalogoBruto.find(p => p.id === venta.producto_id);
    if(prodRef) prodRef.stock_disponible += venta.cantidad; 
    
    ventasStand.splice(index, 1);
    agruparProductos();
    renderizarPOS();
    actualizarResumenStand();
}

function actualizarResumenStand() {
    const tbody = document.getElementById('tabla-stand');
    tbody.innerHTML = '';
    
    let tPiezas = 0, tEfectivo = 0, tTransf = 0, tPendiente = 0, tRegistrado = 0;

    ventasStand.forEach((v, index) => {
        const total = v.cantidad * v.precio_unitario;
        tPiezas += v.cantidad;
        tRegistrado += total;
        
        if (v.pago === 'No') {
            tPendiente += total;
        } else {
            if (v.metodo_pago === 'efectivo') tEfectivo += total;
            if (v.metodo_pago === 'transferencia') tTransf += total;
        }

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong style="color: var(--primary);">${v.nombre}</strong></td>
            <td>${v.talla}</td>
            <td>${v.cantidad}</td>
            <td style="text-transform: capitalize;">${v.metodo_pago}</td>
            <td style="font-weight: 800;">$${total.toFixed(2)}</td>
            <td><span class="badge-periodo" style="background: ${v.pago==='Sí'?'#DCFCE7':'#FEE2E2'}; color: ${v.pago==='Sí'?'#166534':'#991B1B'};">${v.pago}</span></td>
            <td style="font-size: 0.8rem; color: var(--text-muted);">${v.nota}</td>
            <td><button class="btn-delete" style="padding: 4px 8px;" onclick="eliminarFilaStand(${index})">✕</button></td>
        `;
        tbody.appendChild(tr);
    });

    document.getElementById('res-piezas').textContent = tPiezas;
    document.getElementById('res-efectivo').textContent = `$${tEfectivo.toFixed(2)}`;
    document.getElementById('res-transf').textContent = `$${tTransf.toFixed(2)}`;
    document.getElementById('res-pendiente').textContent = `$${tPendiente.toFixed(2)}`;
    document.getElementById('res-total').textContent = `$${tRegistrado.toFixed(2)}`;
}

window.procesarCierreStand = async function() {
    if(ventasStand.length === 0) {
        if(!confirm('No hay ventas para registrar. ¿Cerrar el stand de todos modos?')) return;
        reiniciarStandUI();
        return;
    }

    if(!confirm('¿Estás seguro de cerrar el stand y registrar el corte de caja?')) return;

    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`${API_URL}/merch/corte-caja`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ nombre_stand: standActivo, ventas: ventasStand })
        });

        if (!response.ok) throw new Error('Error al registrar el corte de caja.');
        
        alert(`¡Corte de Caja Exitoso para ${standActivo}! Las transacciones se han guardado.`);
        reiniciarStandUI();
        await cargarMerch(); 
        if (typeof cargarFinanzas === 'function') cargarFinanzas();
    } catch (error) { alert(error.message); }
}

function reiniciarStandUI() {
    standActivo = null;
    ventasStand = [];
    document.getElementById('pos-active').classList.add('hidden');
    document.getElementById('pos-setup').classList.remove('hidden');
    document.getElementById('nombre-stand').value = '';
    document.getElementById('pos-status-text').innerHTML = `Abre un stand para comenzar a registrar ventas.`;
    document.getElementById('btn-toggle-stand').classList.add('hidden');
}

// =================================================================
// 4. EDICIÓN MANUAL Y COMPRA A PROVEEDORES
// =================================================================

let productoEditando = null;

window.abrirModalStock = function(nombreProducto) {
    productoEditando = productosAgrupados.find(p => p.nombre === nombreProducto);
    if(!productoEditando) return;

    document.getElementById('edit-stock-name').textContent = nombreProducto;
    const container = document.getElementById('edit-stock-inputs');
    container.innerHTML = '';

    ['S','M','L','XL'].forEach(t => {
        const tData = productoEditando.tallas[t];
        if(tData) {
            container.innerHTML += `
                <div style="text-align: center;">
                    <label style="font-weight: 800; font-size: 1.2rem;">${t}</label>
                    <input type="number" class="date-input" id="edit-stock-${tData.id}" value="${tData.stock_disponible}" min="0" style="text-align: center; width: 100%; margin-top: 5px; font-size: 1.1rem; font-weight: 700;">
                </div>
            `;
        }
    });

    document.getElementById('modal-editar-stock').classList.remove('hidden');
}

window.cerrarModalStock = () => document.getElementById('modal-editar-stock').classList.add('hidden');

document.getElementById('form-editar-stock').addEventListener('submit', async (e) => {
    e.preventDefault();
    const ajustes = [];
    
    ['S','M','L','XL'].forEach(t => {
        const tData = productoEditando.tallas[t];
        if(tData) {
            const nuevoStock = document.getElementById(`edit-stock-${tData.id}`).value;
            ajustes.push({ id: tData.id, nuevo_stock: parseInt(nuevoStock) });
        }
    });

    try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${API_URL}/merch/stock`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ ajustes })
        });
        if (!res.ok) throw new Error('Error al actualizar');
        cerrarModalStock();
        await cargarMerch();
    } catch (error) { alert(error.message); }
});

window.abrirModalCompra = function() {
    const select = document.getElementById('compra-diseno-select');
    select.innerHTML = '<option value="">Selecciona un diseño...</option>';
    
    productosAgrupados.forEach(p => {
        select.innerHTML += `<option value="${p.nombre}">${p.nombre}</option>`;
    });

    document.getElementById('compra-stock-inputs').innerHTML = '';
    document.getElementById('form-compra-proveedor').reset();
    document.getElementById('modal-compra').classList.remove('hidden');
}

window.cerrarModalCompra = () => document.getElementById('modal-compra').classList.add('hidden');

window.seleccionarDisenoCompra = function() {
    const nombre = document.getElementById('compra-diseno-select').value;
    const producto = productosAgrupados.find(p => p.nombre === nombre);
    const container = document.getElementById('compra-stock-inputs');
    container.innerHTML = '';

    if(producto) {
        ['S','M','L','XL'].forEach(t => {
            const tData = producto.tallas[t];
            if(tData) {
                container.innerHTML += `
                    <div style="text-align: center;">
                        <label style="font-weight: 800; font-size: 1.2rem;">${t}</label>
                        <input type="number" class="date-input" id="compra-qty-${tData.id}" placeholder="0" min="0" style="text-align: center; width: 100%; margin-top: 5px; font-size: 1.1rem; font-weight: 700; color: var(--primary);">
                    </div>
                `;
            }
        });
    }
}

document.getElementById('form-compra-proveedor').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nombre = document.getElementById('compra-diseno-select').value;
    const costo = document.getElementById('compra-costo').value;
    const producto = productosAgrupados.find(p => p.nombre === nombre);
    
    const items = [];
    ['S','M','L','XL'].forEach(t => {
        const tData = producto.tallas[t];
        if(tData) {
            const ingresado = document.getElementById(`compra-qty-${tData.id}`).value;
            if(ingresado && parseInt(ingresado) > 0) {
                items.push({ id: tData.id, cantidad_agregada: parseInt(ingresado) });
            }
        }
    });

    if(items.length === 0) return alert('Debes ingresar al menos 1 pieza en alguna talla.');

    try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${API_URL}/merch/compras`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ items, costo_total: parseFloat(costo), descripcion: `Compra Mercancía: ${nombre}` })
        });
        if (!res.ok) throw new Error('Error al registrar compra');
        cerrarModalCompra();
        await cargarMerch();
        if (typeof cargarFinanzas === 'function') cargarFinanzas(); 
        alert('Compra registrada: El stock se ha sumado y el costo se descontó de la caja.');
    } catch (error) { alert(error.message); }
});

// =================================================================
// 5. FINANZAS / FLUJO DE CAJA Y CUENTAS POR COBRAR
// =================================================================

async function cargarFinanzas() {
    const token = localStorage.getItem('token');
    try {
        const resGeneral = await fetch(`${API_URL}/merch/finanzas`, { headers: { 'Authorization': `Bearer ${token}` } });
        const movimientos = await resGeneral.json();
        const tbody = document.getElementById('tabla-finanzas');
        if(!tbody) return;
        tbody.innerHTML = '';
        
        let balanceTotal = 0, totalEfectivo = 0, totalTransf = 0;
        
        // Filtramos para no mostrar las deudas pendientes en el historial principal
        const movimientosLimpios = movimientos.filter(m => m.tipo_transaccion !== 'deuda_merch');

        movimientosLimpios.forEach(mov => {
            const montoNum = parseFloat(mov.monto);
            balanceTotal += montoNum;
            
            // Calculamos el desglose de efectivo vs transferencia
            if (mov.metodo_pago === 'efectivo') totalEfectivo += montoNum;
            if (mov.metodo_pago === 'transferencia' || mov.metodo_pago === 'tarjeta') totalTransf += montoNum;

            const fecha = new Date(mov.fecha).toLocaleDateString('es-MX', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute:'2-digit' });
            
            // Fila Principal con white-space: nowrap para evitar saltos de línea en la flecha
            const tr = document.createElement('tr');
            tr.className = 'row-clickable';
            tr.onclick = () => toggleDetallesTransaccion(mov.id, tr);
            
            // Damos color rojo a los gastos y verde/normal a los ingresos
            const colorMonto = montoNum < 0 ? 'var(--accent)' : 'var(--text-main)';

            tr.innerHTML = `
                <td>${fecha}</td>
                <td><strong style="color: var(--text-main); font-size: 1.05rem;">${mov.descripcion}</strong></td>
                <td style="text-transform: capitalize; color: var(--text-muted);">${mov.metodo_pago}</td>
                <td style="font-weight: 800; font-size: 1.1rem; color: ${colorMonto}; white-space: nowrap; text-align: right; min-width: 120px;">
                    $${Math.abs(montoNum).toFixed(2)}
                    <span class="toggle-icon" style="margin-left: 10px; color: var(--text-muted); display: inline-block;">▼</span>
                </td>
            `;
            tbody.appendChild(tr);

            // Fila Oculta para los Detalles
            const trDetails = document.createElement('tr');
            trDetails.className = 'details-row';
            trDetails.id = `details-${mov.id}`;
            trDetails.innerHTML = `
                <td colspan="4" style="padding: 0;">
                    <div class="details-container" id="content-${mov.id}">
                        <div style="text-align: center; color: var(--text-muted); font-size: 0.85rem;">Cargando detalles...</div>
                    </div>
                </td>
            `;
            tbody.appendChild(trDetails);
        });

        // Actualizar las tarjetas de desglose
        document.getElementById('finanzas-total').textContent = `$${balanceTotal.toFixed(2)}`;
        document.getElementById('finanzas-efectivo').textContent = `$${totalEfectivo.toFixed(2)}`;
        document.getElementById('finanzas-transferencia').textContent = `$${totalTransf.toFixed(2)}`;

        // Cargar Pendientes de Pago
        const resPendientes = await fetch(`${API_URL}/merch/pendientes`, { headers: { 'Authorization': `Bearer ${token}` } });
        const pendientes = await resPendientes.json();
        const tbodyPendientes = document.getElementById('tabla-pendientes');
        tbodyPendientes.innerHTML = '';

        if(pendientes.length === 0) {
            tbodyPendientes.innerHTML = '<tr><td colspan="4" style="text-align: center; color: var(--text-muted);">No hay deudas pendientes.</td></tr>';
        } else {
            pendientes.forEach(pen => {
                const fecha = new Date(pen.fecha).toLocaleDateString('es-MX', { year: 'numeric', month: 'short', day: 'numeric' });
                const descLimpia = pen.descripcion.replace('- PENDIENTE', '').trim();
                
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${fecha}</td>
                    <td><span style="font-weight: 700;">${descLimpia}</span></td>
                    <td style="color: var(--accent); font-weight: 800; font-size: 1.1rem; white-space: nowrap;">$${parseFloat(pen.monto).toFixed(2)}</td>
                    <td><button type="button" class="btn-primary" style="padding: 6px 12px; font-size: 0.8rem;" onclick="abrirModalCobrar(${pen.id}, '${descLimpia.replace(/'/g, "\\'")}', ${pen.monto})">Registrar Pago</button></td>
                `;
                tbodyPendientes.appendChild(tr);
            });
        }

    } catch (error) { console.error(error); }
}

async function toggleDetallesTransaccion(transaccionId, filaPrincipal) {
    const rowDetails = document.getElementById(`details-${transaccionId}`);
    const contentBox = document.getElementById(`content-${transaccionId}`);
    const isOpen = rowDetails.classList.contains('open');

    if (isOpen) {
        rowDetails.classList.remove('open');
        filaPrincipal.classList.remove('open');
        return;
    }

    rowDetails.classList.add('open');
    filaPrincipal.classList.add('open');

    if (contentBox.getAttribute('data-loaded') === 'true') return;

    try {
        const res = await fetch(`${API_URL}/merch/transaccion/${transaccionId}`, {
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        const detalles = await res.json();

        if(detalles.length === 0) {
            contentBox.innerHTML = '<div style="text-align: center; color: var(--text-muted);">Este es un movimiento manual o traspaso sin detalles de inventario.</div>';
            return;
        }

        let html = '<div style="margin-bottom: 10px; font-size: 0.85rem; font-weight: 800; color: var(--text-muted); text-transform: uppercase;">Desglose de la Sesión</div>';
        
        detalles.forEach(d => {
            const subtotal = d.cantidad * d.precio_unitario;
            const notaHtml = d.notas_detalle && d.notas_detalle !== 'PAGADO' ? `<span style="display: block; font-size: 0.8rem; color: var(--accent); margin-top: 4px;">${d.notas_detalle}</span>` : '';
            
            html += `
                <div class="detail-item">
                    <div style="flex: 2;"><strong>${d.cantidad}x ${d.nombre}</strong> (Talla: ${d.talla_color}) ${notaHtml}</div>
                    <div style="flex: 1; text-align: right;">$${parseFloat(d.precio_unitario).toFixed(2)} c/u</div>
                    <div style="flex: 1; text-align: right;"><strong>$${subtotal.toFixed(2)}</strong></div>
                </div>
            `;
        });

        contentBox.innerHTML = html;
        contentBox.setAttribute('data-loaded', 'true');

    } catch (err) {
        contentBox.innerHTML = '<div style="text-align: center; color: var(--accent);">Error al cargar los detalles.</div>';
    }
}

// Funciones para Cobrar Pendientes
window.abrirModalCobrar = function(id, descripcion, monto) {
    document.getElementById('cobrar-id').value = id;
    document.getElementById('cobrar-desc').textContent = descripcion;
    document.getElementById('cobrar-monto').textContent = `$${parseFloat(monto).toFixed(2)}`;
    document.getElementById('form-cobrar-pendiente').reset();
    document.getElementById('modal-cobrar-pendiente').classList.remove('hidden');
}

window.cerrarModalCobrarPendiente = () => document.getElementById('modal-cobrar-pendiente').classList.add('hidden');

document.getElementById('form-cobrar-pendiente').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('cobrar-id').value;
    const metodo_pago = document.getElementById('cobrar-metodo').value;
    const token = localStorage.getItem('token');

    try {
        const res = await fetch(`${API_URL}/merch/pendientes/${encodeURIComponent(id)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ metodo_pago })
        });
        if(!res.ok) throw new Error('Error al registrar el pago en el servidor.');
        
        cerrarModalCobrarPendiente();
        alert('Pago saldado correctamente. Se ha sumado a tu flujo de caja.');
        await cargarFinanzas(); 
    } catch(error) { alert(error.message); }
});

// Funciones para Nuevo Movimiento Manual y Traspasos
window.abrirModalMovimiento = () => {
    document.getElementById('form-movimiento').reset();
    toggleMetodoPagoMov();
    document.getElementById('modal-movimiento').classList.remove('hidden');
};
window.cerrarModalMovimiento = () => document.getElementById('modal-movimiento').classList.add('hidden');

window.toggleMetodoPagoMov = function() {
    const tipo = document.getElementById('mov-tipo').value;
    const container = document.getElementById('mov-metodo-container');
    
    // Si es un traspaso, ocultamos el selector de método porque el backend lo hace automático
    if (tipo.includes('traspaso')) {
        container.classList.add('hidden');
        document.getElementById('mov-metodo').removeAttribute('required');
    } else {
        container.classList.remove('hidden');
        document.getElementById('mov-metodo').setAttribute('required', 'true');
    }
}

document.getElementById('form-movimiento').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
        tipo: document.getElementById('mov-tipo').value,
        monto: parseFloat(document.getElementById('mov-monto').value),
        metodo: document.getElementById('mov-metodo').value,
        descripcion: document.getElementById('mov-desc').value.trim()
    };

    try {
        const res = await fetch(`${API_URL}/merch/movimiento`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
            body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error('Error al guardar el movimiento');
        
        cerrarModalMovimiento();
        await cargarFinanzas();
        alert('Movimiento registrado exitosamente en el historial.');
    } catch(err) { alert(err.message); }
});

// =================================================================
// 6. CREACIÓN Y EDICIÓN DE DISEÑOS (Metadatos e Imagen)
// =================================================================

window.abrirModalNuevoDiseno = () => {
    document.getElementById('form-nuevo-diseno').reset();
    document.getElementById('nd-imagen-text').textContent = 'Toca para subir la imagen (PNG)';
    document.getElementById('nd-imagen-text').style.color = 'var(--text-main)';
    document.getElementById('modal-nuevo-diseno').classList.remove('hidden');
};
window.cerrarModalNuevoDiseno = () => document.getElementById('modal-nuevo-diseno').classList.add('hidden');

document.getElementById('form-nuevo-diseno').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const fileInput = document.getElementById('nd-imagen');
    if(!fileInput.files[0]) return alert('Debes seleccionar una imagen PNG.');

    const file = fileInput.files[0];
    const reader = new FileReader();

    reader.onloadend = async function() {
        const payload = {
            nombre: document.getElementById('nd-nombre').value,
            tipo: document.getElementById('nd-tipo').value,
            precio_compra: document.getElementById('nd-costo').value,
            precio_venta: document.getElementById('nd-precio').value,
            imagenBase64: reader.result, 
            tallas: {
                'S': parseInt(document.getElementById('nd-s').value),
                'M': parseInt(document.getElementById('nd-m').value),
                'L': parseInt(document.getElementById('nd-l').value),
                'XL': parseInt(document.getElementById('nd-xl').value)
            }
        };

        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${API_URL}/merch/disenos`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(payload)
            });
            if (!res.ok) throw new Error('Error al guardar diseño');
            
            cerrarModalNuevoDiseno();
            await cargarMerch();
            alert('¡Diseño e imagen guardados exitosamente!');
        } catch(err) { alert(err.message); }
    };

    reader.readAsDataURL(file);
});

window.abrirModalEditarDiseno = (nombre, tipo, precio, costo) => {
    document.getElementById('ed-nombre-original').value = nombre;
    document.getElementById('ed-nombre').value = nombre;
    document.getElementById('ed-tipo').value = tipo;
    document.getElementById('ed-precio').value = precio;
    document.getElementById('ed-costo').value = costo;
    document.getElementById('modal-editar-diseno').classList.remove('hidden');
};
window.cerrarModalEditarDiseno = () => document.getElementById('modal-editar-diseno').classList.add('hidden');

document.getElementById('form-editar-diseno').addEventListener('submit', async (e) => {
    e.preventDefault();
    const original = document.getElementById('ed-nombre-original').value;
    const payload = {
        nombre_nuevo: document.getElementById('ed-nombre').value,
        tipo: document.getElementById('ed-tipo').value,
        precio_compra: document.getElementById('ed-costo').value,
        precio_venta: document.getElementById('ed-precio').value
    };

    try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${API_URL}/merch/disenos/${encodeURIComponent(original)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error('Error al actualizar diseño');
        cerrarModalEditarDiseno();
        await cargarMerch();
    } catch(err) { alert(err.message); }
});