// stock-extras.js

class ModulosExtraStock {
    constructor() {
        this.urlAppsScript = 'https://script.google.com/macros/s/AKfycbxechSb9x2TtDrI_E8egBEkGjZOOFGMXNl5UiBjB9s8n_hJwH6qGHe5aEMMENaEO39H/exec';
        this.tipoActual = null;
        this.headers = [];
        this.filas = [];
        this.filasFiltradas = [];
        this.modoSeleccion = false;
        this.seleccionados = new Set();
        this.textoBusqueda = '';
        this.filtroSecundario = '';
        this.timersGuardado = {};

        this.config = {
            resumen: {
                titulo: '📊 Resumen de Inventario',
                subtitulo: '...',
                color: '#ffb74d',
                filtroCol: 0,
                filtroLabel: 'Todas las marcas'
            },
            accesorios: {
                titulo: '🧰 Accesorios y Materiales',
                subtitulo: '...',
                color: '#90caf9',
                filtroCol: 0,
                filtroLabel: 'Todos'
            },
            sensores: {
                titulo: '📡 SensoresFyT',
                subtitulo: '...',
                color: '#00e676',
                filtroCol: 9,
                filtroLabel: 'Todos los estados'
            },
            envios: {
                titulo: '🚚 Resumen de Envíos',
                subtitulo: 'Stock en resguardo por taller/técnico, valor total, días rezagados y envíos del mes anterior.',
                color: '#ce93d8',
                filtroCol: 1,
                filtroLabel: 'Todas las plazas'
            }
        };
    }

    abrir(tipo) {
        this.tipoActual = tipo;
        this.modoSeleccion = false;
        this.seleccionados.clear();
        this.textoBusqueda = '';
        this.filtroSecundario = '';

        this.crearModalPrincipal();
        this.cargarDatos();
    }

    cerrar() {
        const modal = document.getElementById('modal-stock-extra');
        if (modal) modal.remove();
        this.cerrarSubmodal();
    }

    cerrarSubmodal() {
        const sub = document.getElementById('submodal-stock-extra');
        if (sub) sub.remove();
    }

    crearModalPrincipal() {
        const existente = document.getElementById('modal-stock-extra');
        if (existente) existente.remove();

        const cfg = this.config[this.tipoActual];

        const html = `
            <div id="modal-stock-extra" style="position: fixed; inset: 0; background: rgba(0,0,0,0.85); z-index: 9990; display: flex; justify-content: center; align-items: center; padding: 20px;">
                <div style="background: #141414; border: 1px solid ${cfg.color}; border-radius: 12px; width: 96%; max-width: 1450px; height: 90vh; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 15px 50px rgba(0,0,0,0.8);">
                    
                    <!-- ENCABEZADO -->
                    <div style="padding: 16px 22px; background: #1c1c1c; border-bottom: 1px solid #333; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
                        <div>
                            <h2 style="margin: 0; color: ${cfg.color}; font-size: 1.3rem;">${cfg.titulo}</h2>
                            <p style="margin: 3px 0 0 0; color: #888; font-size: 0.82rem;">${cfg.subtitulo}</p>
                        </div>
                        <button onclick="appStockExtras.cerrar()" style="background: #2b2b2b; color: #fff; border: 1px solid #444; border-radius: 8px; padding: 8px 14px; cursor: pointer; font-weight: bold;">✖ Cerrar</button>
                    </div>

                    <!-- BARRA DE CONTROLES -->
                    <div style="padding: 12px 22px; background: #181818; border-bottom: 1px solid #2c2c2c; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
                        <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap; flex: 1;">
                            <input type="text" id="extra-buscador" placeholder="🔎 Filtrar por texto, marca, IMEI, descripción..." oninput="appStockExtras.filtrar(this.value)" style="background: #111; color: #fff; border: 1px solid #444; padding: 8px 12px; border-radius: 6px; min-width: 260px; font-size: 0.85rem;">
                            <select id="extra-filtro-sec" onchange="appStockExtras.cambiarFiltroSecundario(this.value)" style="background: #111; color: #fff; border: 1px solid #444; padding: 8px 12px; border-radius: 6px; font-size: 0.85rem;">
                                <option value="">${cfg.filtroLabel}</option>
                            </select>
                            <span id="extra-contador-total" style="color: #888; font-size: 0.82rem;">0 registros</span>
                        </div>

                        <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
                            <span id="extra-badge-seleccion" style="display: none; background: rgba(255,183,77,0.15); color: #ffb74d; border: 1px solid #ffb74d; padding: 5px 11px; border-radius: 16px; font-size: 0.8rem; font-weight: bold;">0 seleccionados</span>
                            <button id="extra-btn-agregar" onclick="appStockExtras.abrirFormulario()" style="background: #00c853; color: #000; border: none; padding: 8px 14px; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 0.84rem;">➕ Añadir</button>
                            <button id="extra-btn-seleccion" onclick="appStockExtras.toggleSeleccion()" style="background: #2b2b2b; color: #fff; border: 1px solid #555; padding: 8px 14px; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 0.84rem;">☑️ Seleccionar</button>
                            <button id="extra-btn-eliminar-lote" onclick="appStockExtras.eliminarSeleccionados()" style="display: none; background: #d32f2f; color: #fff; border: none; padding: 8px 14px; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 0.84rem;">🗑️ Eliminar (0)</button>
                            <button onclick="appStockExtras.exportarExcel()" style="background: #2e7d32; color: #fff; border: 1px solid #4caf50; padding: 8px 12px; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 0.84rem;">📥 Excel</button>
                            <button onclick="appStockExtras.cargarDatos()" style="background: #2b2b2b; color: #ffb74d; border: 1px solid #444; padding: 8px 12px; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 0.84rem;">🔄</button>
                        </div>
                    </div>

                    <!-- TABLA -->
                    <div id="extra-tabla-wrapper" style="flex: 1; overflow: auto; padding: 0;">
                        <p style="text-align: center; color: #ffb74d; padding: 50px; font-size: 1rem;">⏳ Cargando datos desde Google Sheets...</p>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', html);
    }

    async cargarDatos() {
        const wrapper = document.getElementById('extra-tabla-wrapper');
        if (wrapper) {
            wrapper.innerHTML = '<p style="text-align: center; color: #ffb74d; padding: 50px; font-size: 1rem;">⏳ Cargando datos desde Google Sheets...</p>';
        }

        try {
            if (this.tipoActual === 'envios') {
            try {
                await fetch(this.urlAppsScript, {
                    method: 'POST',
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify({ accion: 'recalcular_resumen_envios' })
                });
            } catch (e) {
                console.warn('No se pudo recalcular Resumen Envios:', e);
            }
        }
            const resp = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ accion: 'obtener_extra_stock', tipo: this.tipoActual })
            });
            const data = await resp.json();

            if (!data.success) {
                if (wrapper) wrapper.innerHTML = `<p style="text-align: center; color: #ff5252; padding: 40px;">❌ ${data.error}</p>`;
                return;
            }

            this.headers = data.headers || [];
            this.filas = data.filas || [];
            this.seleccionados.clear();
            this.poblarFiltroSecundario();
            this.aplicarFiltrosYRenderizar();
        } catch (err) {
            if (wrapper) wrapper.innerHTML = `<p style="text-align: center; color: #ff5252; padding: 40px;">❌ Error de red al conectar con Sheets.</p>`;
        }
    }

    poblarFiltroSecundario() {
        const select = document.getElementById('extra-filtro-sec');
        if (!select) return;
        const cfg = this.config[this.tipoActual];

        if (this.tipoActual === 'accesorios') {
            select.innerHTML = `
                <option value="">Todos los niveles</option>
                <option value="BAJO">🔴 Stock Bajo (≤ 15)</option>
                <option value="MEDIO">🟡 Stock Medio (16 - 50)</option>
                <option value="ALTO">🟢 Stock Normal (> 50)</option>
            `;
            return;
        }

        const col = cfg.filtroCol;
        const unicos = [...new Set(this.filas.map(f => String(f.valores[col] || '').trim()).filter(Boolean))].sort();
        select.innerHTML = `<option value="">${cfg.filtroLabel}</option>` +
            unicos.map(u => `<option value="${u}">${u}</option>`).join('');
    }

    filtrar(texto) {
        this.textoBusqueda = String(texto || '').toLowerCase().trim();
        this.aplicarFiltrosYRenderizar();
    }

    cambiarFiltroSecundario(valor) {
        this.filtroSecundario = valor;
        this.aplicarFiltrosYRenderizar();
    }

    aplicarFiltrosYRenderizar() {
        const cfg = this.config[this.tipoActual];

        this.filasFiltradas = this.filas.filter(f => {
            const pasaTexto = !this.textoBusqueda || f.valores.some(v => String(v || '').toLowerCase().includes(this.textoBusqueda));
            if (!pasaTexto) return false;

            if (!this.filtroSecundario) return true;

            if (this.tipoActual === 'accesorios') {
                const cant = parseFloat(String(f.valores[1] || '0').replace(/[^0-9.-]/g, '')) || 0;
                if (this.filtroSecundario === 'BAJO') return cant <= 15;
                if (this.filtroSecundario === 'MEDIO') return cant > 15 && cant <= 50;
                if (this.filtroSecundario === 'ALTO') return cant > 50;
            } else if (cfg.filtroCol !== null) {
                return String(f.valores[cfg.filtroCol] || '').trim() === this.filtroSecundario;
            }
            return true;
        });

        const contador = document.getElementById('extra-contador-total');
        if (contador) contador.innerText = `${this.filasFiltradas.length} de ${this.filas.length} registro(s)`;

        this.renderizarTabla();
    }

    formatearCelda(valor, colIdx) {
        const txt = String(valor || '');

        if (this.tipoActual === 'resumen') {
            if (colIdx === 0) return `<b style="color: #4dd0e1;">${txt}</b>`;
            if (colIdx === 4) {
                const n = parseFloat(txt) || 0;
                const bg = n === 0 ? 'rgba(244,67,54,0.25)' : (n <= 10 ? 'rgba(255,193,7,0.25)' : 'rgba(0,230,118,0.2)');
                const col = n === 0 ? '#ff5252' : (n <= 10 ? '#ffd54f' : '#00e676');
                return `<span style="background:${bg}; color:${col}; padding:3px 10px; border-radius:6px; font-weight:bold;">${txt}</span>`;
            }
            if (colIdx === 10) {
                const n = parseFloat(txt) || 0;
                return `<span style="color:${n > 0 ? '#ff5252' : '#888'}; font-weight:${n > 0 ? 'bold' : 'normal'};">${txt}</span>`;
            }
            if (colIdx === 13) return `<b style="color:#ffb74d;">${txt}</b>`;
        }

        if (this.tipoActual === 'accesorios') {
            if (colIdx === 0) return `<b style="color:#fff;">${txt}</b>`;
            if (colIdx === 1) {
                const n = parseFloat(txt.replace(/[^0-9.-]/g, '')) || 0;
                const bg = n <= 15 ? 'rgba(244,67,54,0.25)' : (n <= 50 ? 'rgba(255,193,7,0.25)' : 'rgba(0,230,118,0.18)');
                const col = n <= 15 ? '#ff5252' : (n <= 50 ? '#ffd54f' : '#00e676');
                return `<span style="background:${bg}; color:${col}; padding:4px 12px; border-radius:8px; font-weight:bold; display:inline-block; min-width:45px; text-align:center;">${txt}</span>`;
            }
        }

        if (this.tipoActual === 'sensores') {
            if (colIdx === 0) return `<b style="color:#4dd0e1;">${txt}</b>`;
            if (colIdx === 3 || colIdx === 4 || colIdx === 6) return `<span style="font-family:monospace; color:#ffb74d;">${txt}</span>`;
            if (colIdx === 9) {
                const up = txt.toUpperCase();
                const esInst = up.includes('INSTALADO');
                const bg = esInst ? 'rgba(0,230,118,0.18)' : 'rgba(158,158,158,0.18)';
                const col = esInst ? '#00e676' : '#ccc';
                return `<span style="background:${bg}; color:${col}; border:1px solid ${col}50; padding:3px 9px; border-radius:10px; font-size:0.75rem; font-weight:bold;">${txt}</span>`;
            }
        }

        return txt;
    }

    renderizarTabla() {
        const wrapper = document.getElementById('extra-tabla-wrapper');
        if (!wrapper) return;

        if (this.filasFiltradas.length === 0) {
            wrapper.innerHTML = '<p style="text-align: center; color: #777; padding: 40px;">No se encontraron registros.</p>';
            this.actualizarUITabSeleccion();
            return;
        }

        const thCheck = this.modoSeleccion
            ? `<th style="width: 38px; text-align: center; padding: 10px; background: #1f1f1f; position: sticky; top: 0; z-index: 2;">
                   <input type="checkbox" id="extra-check-all" onclick="appStockExtras.toggleTodos(this)">
               </th>`
            : '';

        const ths = this.headers.map(h =>
            `<th style="padding: 10px 12px; text-align: left; background: #1f1f1f; color: #ffb74d; font-size: 0.74rem; text-transform: uppercase; border-bottom: 1px solid #333; position: sticky; top: 0; z-index: 2; white-space: nowrap;">${h}</th>`
        ).join('');

        const tbodyHTML = this.filasFiltradas.map(f => {
            const checked = this.seleccionados.has(f.filaSheet) ? 'checked' : '';
            const tdCheck = this.modoSeleccion
                ? `<td style="text-align: center; padding: 9px; border-bottom: 1px solid #242424;">
                       <input type="checkbox" class="extra-check-item" value="${f.filaSheet}" ${checked} onchange="appStockExtras.toggleFila(${f.filaSheet}, this.checked)">
                   </td>`
                : '';

            const tds = this.headers.map((_, i) => {
                const idCelda = (this.tipoActual === 'accesorios' && i === 1) ? `id="extra-exist-${f.filaSheet}"` : '';
                return `<td ${idCelda} style="padding: 9px 12px; border-bottom: 1px solid #242424; font-size: 0.83rem; color: #ddd; white-space: nowrap;">${this.formatearCelda(f.valores[i], i)}</td>`;
            }).join('');

            let accionesHTML = '';
            if (this.tipoActual === 'accesorios' && !this.modoSeleccion) {
                accionesHTML = `
                    <div style="display: inline-flex; align-items: center; gap: 6px; justify-content: center;">
                        <button onclick="appStockExtras.ajustarExistencia(${f.filaSheet}, -1)" title="Restar 1"
                            style="width: 28px; height: 28px; background: rgba(244,67,54,0.18); color: #ff5252; border: 1px solid #f4433660; border-radius: 6px; cursor: pointer; font-weight: bold; font-size: 1rem; line-height: 1;">−</button>
                        <button onclick="appStockExtras.ajustarExistencia(${f.filaSheet}, 1)" title="Sumar 1"
                            style="width: 28px; height: 28px; background: rgba(0,230,118,0.18); color: #00e676; border: 1px solid #00e67660; border-radius: 6px; cursor: pointer; font-weight: bold; font-size: 1rem; line-height: 1;">+</button>
                        <input type="text" inputmode="numeric" id="extra-sumar-${f.filaSheet}" placeholder="+ Cant. ↵"
                            title="Escribe una cantidad y presiona Enter para sumar (acepta negativos para restar)"
                            onkeydown="if(event.key==='Enter'){ event.preventDefault(); appStockExtras.sumarDesdeInput(${f.filaSheet}, this); }"
                            onfocus="this.style.borderColor='#42a5f5'" onblur="this.style.borderColor='#444'"
                            style="width: 80px; padding: 5px 7px; background: #111; color: #fff; border: 1px solid #444; border-radius: 6px; font-size: 0.8rem; text-align: center; outline: none;">
                        <span id="extra-sync-${f.filaSheet}" style="font-size: 0.78rem; min-width: 18px; display: inline-block; text-align: left;"></span>
                    </div>
                `;
            } else {
                accionesHTML = `
                    <button onclick="appStockExtras.abrirFormulario(${f.filaSheet})" title="Editar" style="background: #2b2b2b; color: #ffb74d; border: 1px solid #444; padding: 4px 8px; border-radius: 5px; cursor: pointer; font-size: 0.78rem; margin-right: 4px;">✏️</button>
                    <button onclick="appStockExtras.eliminarUno(${f.filaSheet})" title="Eliminar" style="background: #2b2b2b; color: #ff5252; border: 1px solid #444; padding: 4px 8px; border-radius: 5px; cursor: pointer; font-size: 0.78rem;">🗑️</button>
                `;
            }

            return `
                <tr onmouseover="this.style.background='rgba(255,183,77,0.05)'" onmouseout="this.style.background='transparent'">
                    ${tdCheck}
                    ${tds}
                    <td style="padding: 8px 12px; border-bottom: 1px solid #242424; text-align: center; white-space: nowrap;">
                        ${accionesHTML}
                    </td>
                </tr>
            `;
        }).join('');

        wrapper.innerHTML = `
            <table style="width: 100%; border-collapse: collapse;">
                <thead>
                    <tr>
                        ${thCheck}
                        ${ths}
                        <th style="padding: 10px 12px; text-align: center; background: #1f1f1f; color: #ffb74d; font-size: 0.74rem; text-transform: uppercase; border-bottom: 1px solid #333; position: sticky; top: 0; z-index: 2;">ACCIONES</th>
                    </tr>
                </thead>
                <tbody>${tbodyHTML}</tbody>
            </table>
        `;

        this.actualizarUITabSeleccion();
    }

    // --- AJUSTE RÁPIDO DE EXISTENCIAS (ACCESORIOS Y MATERIALES) ---
    sumarDesdeInput(filaSheet, inputEl) {
        if (!inputEl) return;
        const raw = inputEl.value.trim().replace(',', '.');
        const cantidad = parseFloat(raw);
        if (isNaN(cantidad) || cantidad === 0) {
            inputEl.value = '';
            return;
        }
        inputEl.value = '';
        this.ajustarExistencia(filaSheet, cantidad, true);
    }

    ajustarExistencia(filaSheet, delta, inmediato = false) {
        const registro = this.filas.find(f => f.filaSheet === filaSheet);
        if (!registro) return;

        const actual = parseFloat(String(registro.valoresCrudos[1] ?? registro.valores[1] ?? '0').replace(/[^0-9.-]/g, '')) || 0;
        const nueva = Math.max(0, Math.round((actual + delta) * 100) / 100);

        registro.valores[1] = String(nueva);
        registro.valoresCrudos[1] = nueva;

        const celdaExist = document.getElementById(`extra-exist-${filaSheet}`);
        if (celdaExist) {
            celdaExist.innerHTML = this.formatearCelda(String(nueva), 1);
        }

        const indicador = document.getElementById(`extra-sync-${filaSheet}`);
        if (indicador) indicador.innerText = '⏳';

        if (this.timersGuardado[filaSheet]) {
            clearTimeout(this.timersGuardado[filaSheet]);
        }

        const ejecutarGuardado = async () => {
            try {
                const valoresActualizar = registro.valoresCrudos.map((v, i) => i === 1 ? nueva : (v ?? ''));
                const resp = await fetch(this.urlAppsScript, {
                    method: 'POST',
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify({
                        accion: 'editar_extra_stock',
                        tipo: 'accesorios',
                        filaSheet: filaSheet,
                        valores: valoresActualizar
                    })
                });
                const data = await resp.json();
                const ind = document.getElementById(`extra-sync-${filaSheet}`);
                if (data.success) {
                    if (ind) {
                        ind.innerText = '✅';
                        setTimeout(() => { if (ind && ind.innerText === '✅') ind.innerText = ''; }, 1800);
                    }
                } else {
                    if (ind) ind.innerText = '❌';
                    alert('❌ Error al guardar existencia: ' + data.error);
                    this.cargarDatos();
                }
            } catch (e) {
                const ind = document.getElementById(`extra-sync-${filaSheet}`);
                if (ind) ind.innerText = '❌';
                alert('❌ Error de red al actualizar existencia.');
            }
        };

        if (inmediato) {
            ejecutarGuardado();
        } else {
            this.timersGuardado[filaSheet] = setTimeout(ejecutarGuardado, 500);
        }
    }

    // --- SELECCIÓN MÚLTIPLE ---
    toggleSeleccion() {
        this.modoSeleccion = !this.modoSeleccion;
        if (!this.modoSeleccion) this.seleccionados.clear();
        this.renderizarTabla();
    }

    toggleFila(filaSheet, marcado) {
        if (marcado) this.seleccionados.add(filaSheet);
        else this.seleccionados.delete(filaSheet);
        this.actualizarUITabSeleccion();
    }

    toggleTodos(master) {
        this.filasFiltradas.forEach(f => {
            if (master.checked) this.seleccionados.add(f.filaSheet);
            else this.seleccionados.delete(f.filaSheet);
        });
        document.querySelectorAll('.extra-check-item').forEach(cb => cb.checked = master.checked);
        this.actualizarUITabSeleccion();
    }

    actualizarUITabSeleccion() {
        const badge = document.getElementById('extra-badge-seleccion');
        const btnSel = document.getElementById('extra-btn-seleccion');
        const btnDel = document.getElementById('extra-btn-eliminar-lote');
        const n = this.seleccionados.size;

        if (this.modoSeleccion) {
            if (badge) {
                badge.style.display = 'inline-block';
                badge.innerText = n === 1 ? '1 seleccionado' : `${n} seleccionados`;
            }
            if (btnSel) btnSel.innerText = '✖ Cancelar';
            if (btnDel) {
                btnDel.style.display = 'inline-block';
                btnDel.innerText = `🗑️ Eliminar (${n})`;
            }
        } else {
            if (badge) badge.style.display = 'none';
            if (btnSel) btnSel.innerText = '☑️ Seleccionar';
            if (btnDel) btnDel.style.display = 'none';
        }
    }

    // --- AÑADIR / EDITAR ---
    abrirFormulario(filaSheet = null) {
        this.cerrarSubmodal();
        const esEdicion = filaSheet !== null;
        const registro = esEdicion ? this.filas.find(f => f.filaSheet === filaSheet) : null;
        const cfg = this.config[this.tipoActual];

        const formulasRef = (!esEdicion && this.tipoActual === 'resumen' && this.filas.length > 0)
            ? this.filas[0].formulas
            : [];

        const camposHTML = this.headers.map((h, i) => {
            const esFormula = esEdicion ? (registro.formulas && registro.formulas[i]) : Boolean(formulasRef[i]);
            const valor = esEdicion ? (registro.valoresCrudos[i] ?? '') : '';

            if (esFormula) {
                return `
                    <div>
                        <label style="display:block; color:#888; font-size:0.78rem; margin-bottom:4px;">${h} <span style="color:#ffb74d;">(ƒx automática)</span></label>
                        <input type="text" id="extra-campo-${i}" value="${esEdicion ? registro.valores[i] : 'Se calcula automático'}" disabled style="width:100%; padding:8px; background:#1a1a1a; border:1px dashed #333; color:#777; border-radius:6px; box-sizing:border-box;">
                    </div>
                `;
            }

            return `
                <div>
                    <label style="display:block; color:#ccc; font-size:0.78rem; margin-bottom:4px;">${h}:</label>
                    <input type="text" id="extra-campo-${i}" value="${String(valor).replace(/"/g, '&quot;')}" style="width:100%; padding:8px; background:#111; border:1px solid #444; color:#fff; border-radius:6px; box-sizing:border-box;">
                </div>
            `;
        }).join('');

        const columnasGrid = this.headers.length <= 2 ? '1fr' : '1fr 1fr';

        const subHTML = `
            <div id="submodal-stock-extra" style="position: fixed; inset: 0; background: rgba(0,0,0,0.8); z-index: 9999; display: flex; justify-content: center; align-items: center; padding: 15px;">
                <div style="background: #1e1e1e; border: 1px solid ${cfg.color}; border-radius: 12px; padding: 22px; width: 100%; max-width: 620px; max-height: 88vh; overflow-y: auto;">
                    <h3 style="margin: 0 0 15px 0; color: ${cfg.color};">${esEdicion ? '✏️ Editar Registro' : '➕ Añadir Registro'} — ${cfg.titulo}</h3>
                    <div style="display: grid; grid-template-columns: ${columnasGrid}; gap: 12px;">
                        ${camposHTML}
                    </div>
                    <div style="display: flex; gap: 12px; margin-top: 20px;">
                        <button onclick="appStockExtras.cerrarSubmodal()" style="flex: 1; padding: 10px; background: #333; color: #fff; border: 1px solid #555; border-radius: 6px; cursor: pointer; font-weight: bold;">Cancelar</button>
                        <button id="extra-btn-guardar-form" onclick="appStockExtras.guardarFormulario(${esEdicion ? filaSheet : 'null'})" style="flex: 1; padding: 10px; background: ${cfg.color}; color: #111; border: none; border-radius: 6px; cursor: pointer; font-weight: bold;">💾 Guardar</button>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', subHTML);
    }

    async guardarFormulario(filaSheet) {
        const esEdicion = filaSheet !== null;
        const btn = document.getElementById('extra-btn-guardar-form');
        if (btn) { btn.innerText = '⏳ Guardando...'; btn.disabled = true; }

        const valores = this.headers.map((_, i) => {
            const el = document.getElementById(`extra-campo-${i}`);
            if (!el || el.disabled) return '';
            return el.value.trim();
        });

        try {
            const resp = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: esEdicion ? 'editar_extra_stock' : 'agregar_extra_stock',
                    tipo: this.tipoActual,
                    filaSheet: filaSheet,
                    valores: valores
                })
            });
            const data = await resp.json();
            if (data.success) {
                this.cerrarSubmodal();
                this.cargarDatos();
            } else {
                alert('❌ Error: ' + data.error);
                if (btn) { btn.innerText = '💾 Guardar'; btn.disabled = false; }
            }
        } catch (e) {
            alert('❌ Error de red al guardar.');
            if (btn) { btn.innerText = '💾 Guardar'; btn.disabled = false; }
        }
    }

    // --- ELIMINAR ---
    async eliminarUno(filaSheet) {
        if (!confirm('🗑️ ¿Seguro que deseas eliminar este registro de Google Sheets?')) return;
        await this.ejecutarEliminacion([filaSheet]);
    }

    async eliminarSeleccionados() {
        const filas = Array.from(this.seleccionados);
        if (filas.length === 0) return alert('⚠️ Selecciona al menos un registro.');
        if (!confirm(`🗑️ ¿Seguro que deseas eliminar ${filas.length} registro(s) de Google Sheets?`)) return;
        await this.ejecutarEliminacion(filas);
    }

    async ejecutarEliminacion(filas) {
        try {
            const resp = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: 'eliminar_extra_stock',
                    tipo: this.tipoActual,
                    filas: filas
                })
            });
            const data = await resp.json();
            if (data.success) {
                alert('✅ ' + data.mensaje);
                this.modoSeleccion = false;
                this.seleccionados.clear();
                this.cargarDatos();
            } else {
                alert('❌ Error: ' + data.error);
            }
        } catch (e) {
            alert('❌ Error de red al eliminar.');
        }
    }

    // --- EXPORTAR EXCEL ---
    exportarExcel() {
        if (typeof XLSX === 'undefined' || this.filasFiltradas.length === 0) return;
        const datos = this.filasFiltradas.map(f => {
            const obj = {};
            this.headers.forEach((h, i) => { obj[h || `Col_${i + 1}`] = f.valores[i] || ''; });
            return obj;
        });
        const hoja = XLSX.utils.json_to_sheet(datos);
        const libro = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(libro, hoja, this.tipoActual.toUpperCase());
        const fecha = new Date().toISOString().slice(0, 10);
        XLSX.writeFile(libro, `Stock_${this.tipoActual}_${fecha}.xlsx`);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.appStockExtras = new ModulosExtraStock();
});
