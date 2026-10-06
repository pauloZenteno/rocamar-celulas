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
        if (talla === 'XXL') return; // Se omite la talla XXL

        if (!mapa[prod.nombre]) {
            // Genera el nombre del archivo PNG eliminando espacios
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
                <div class="size-grid" style="margin-bottom: 15px;">
                    ${['S','M','L','XL'].map(t => {
                        const tData = p.tallas[t];
                        const stock = tData ? tData.stock_disponible : 0;
                        const stockClass = stock === 0 ? 'out' : '';
                        return `<div class="size-box ${stockClass}"><span>${t}</span><b>${stock}</b></div>`;
                    }).join('')}
                </div>
                <button class="btn-secondary" style="width: 100%; padding: 8px; font-size: 0.8rem;" onclick="abrirModalStock('${p.nombre}')">Editar Stock</button>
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
    
    // Muestra el botón de cerrar en el header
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
    document.getElementById('fila-metodo-container').classList.remove('hidden'); // Reset estado
    document.getElementById('modal-venta-fila').classList.remove('hidden');
}

window.cerrarModalVentaFila = () => document.getElementById('modal-venta-fila').classList.add('hidden');

// Ocultar Método de Pago si no han pagado
document.getElementById('fila-pago').addEventListener('change', (e) => {
    const metodoContainer = document.getElementById('fila-metodo-container');
    if (e.target.value === 'No') {
        metodoContainer.classList.add('hidden');
        document.getElementById('fila-metodo').value = ''; // Vaciar
    } else {
        metodoContainer.classList.remove('hidden');
        document.getElementById('fila-metodo').value = 'efectivo'; // Default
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
    
    // El método se extrae solo si el pago es "Sí"
    const metodo = pago === 'Sí' ? document.getElementById('fila-metodo').value : 'Pendiente';
    
    const prodRef = catalogoBruto.find(p => p.id === id);
    if(cant > prodRef.stock_disponible) return alert('No hay stock suficiente para esta venta.');

    ventasStand.push({
        producto_id: id, nombre, talla, precio_unitario: precio,
        cantidad: cant, metodo_pago: metodo, pago, nota
    });

    prodRef.stock_disponible -= cant; // Resta local
    
    cerrarModalVentaFila();
    agruparProductos();
    renderizarPOS();
    actualizarResumenStand();
});

window.eliminarFilaStand = function(index) {
    const venta = ventasStand[index];
    const prodRef = catalogoBruto.find(p => p.id === venta.producto_id);
    if(prodRef) prodRef.stock_disponible += venta.cantidad; // Devolución local
    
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
    document.getElementById('btn-toggle-stand').classList.add('hidden'); // Ocultar botón del header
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
        // Cargar Historial General
        const resGeneral = await fetch(`${API_URL}/merch/finanzas`, { headers: { 'Authorization': `Bearer ${token}` } });
        const movimientos = await resGeneral.json();
        const tbody = document.getElementById('tabla-finanzas');
        if(!tbody) return;
        tbody.innerHTML = '';
        
        let totalIngresos = 0;
        movimientos.forEach(mov => {
            totalIngresos += parseFloat(mov.monto);
            const fecha = new Date(mov.fecha).toLocaleDateString('es-MX', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute:'2-digit' });
            
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${fecha}</td>
                <td><span style="font-weight: 800;">${mov.descripcion}</span></td>
                <td style="text-transform: capitalize;">${mov.metodo_pago}</td>
                <td style="color: var(--primary); font-weight: 800;">$${parseFloat(mov.monto).toFixed(2)}</td>
            `;
            tbody.appendChild(tr);
        });

        document.getElementById('finanzas-ingresos').textContent = `$${totalIngresos.toFixed(2)}`;
        document.getElementById('finanzas-movimientos').textContent = movimientos.length;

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
                // Limpiamos la descripción visualmente para que no ensucie
                const descLimpia = pen.descripcion.replace('- PENDIENTE', '').trim();
                
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${fecha}</td>
                    <td><span style="font-weight: 700;">${descLimpia}</span></td>
                    <td style="color: #991B1B; font-weight: 800; font-size: 1.1rem;">$${parseFloat(pen.monto).toFixed(2)}</td>
                    <td><button class="btn-primary" style="padding: 6px 12px; font-size: 0.8rem;" onclick="abrirModalCobrar(${pen.id}, '${descLimpia}', ${pen.monto})">Registrar Pago</button></td>
                `;
                tbodyPendientes.appendChild(tr);
            });
        }

    } catch (error) { console.error(error); }
}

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
        const res = await fetch(`${API_URL}/merch/pendientes/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ metodo_pago })
        });
        if(!res.ok) throw new Error('Error al registrar el pago');
        
        cerrarModalCobrarPendiente();
        alert('Pago saldado correctamente.');
        cargarFinanzas(); // Actualiza la tabla de deudas e historial
    } catch(error) { alert(error.message); }
});