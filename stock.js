// js/stock.js

class ControlInventario {
    constructor() {
        this.tbody = document.getElementById('tbody-stock');
        this.inventarioGlobal = []; 
        this.datosMostrados = [];
        this.sheetId = '1JpRyU-cFuGpmZpfuTil7FicbyFUrX3GS_nMUZLSUKKM';
        this.urlAppsScript = 'https://script.google.com/macros/s/AKfycbxechSb9x2TtDrI_E8egBEkGjZOOFGMXNl5UiBjB9s8n_hJwH6qGHe5aEMMENaEO39H/exec';
        
        this.modoSeleccion = false;
        this.sortCol = '';
        this.sortAsc = true;
        this.cargarDatos();
    }

    escaparHTML(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    normalizarTexto(t) {
        return String(t || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toUpperCase()
            .replace(/\s+/g, ' ')
            .trim();
    }

    obtenerTiposProgramacion() {
        const ignorar = new Set([
            '',
            'N/A',
            'S/N',
            'TIPO DE SERVICIO',
            'TIPO DE PROGRAMACION',
            'TIPO PROGRAMACION'
        ]);
        const mapa = new Map();

        (this.inventarioGlobal || []).forEach(eq => {
            const val = String(eq.tipoServicio || '').replace(/\s+/g, ' ').trim();
            const key = this.normalizarTexto(val);
            if (!ignorar.has(key) && !mapa.has(key)) {
                mapa.set(key, val);
            }
        });

        return Array.from(mapa.values()).sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
    }

    obtenerTipoProgramacionDefault() {
        const existentes = this.obtenerTiposProgramacion();
        const matchExacto = existentes.find(v => this.normalizarTexto(v) === 'SIN PROGRAMACION');
        if (matchExacto) return matchExacto;

        const matchProg = existentes.find(v => this.normalizarTexto(v) === 'SIN PROGRAMAR');
        if (matchProg) return matchProg;

        return 'SIN PROGRAMACION';
    }

    construirOpcionesTipoProgramacion(valorActual = '', esAgregar = false) {
        const opciones = this.obtenerTiposProgramacion();
        const defVal = this.obtenerTipoProgramacionDefault();
        const defKey = this.normalizarTexto(defVal);

        if (!opciones.some(op => this.normalizarTexto(op) === defKey)) {
            opciones.unshift(defVal);
        }

        const valLimpio = String(valorActual || '').replace(/\s+/g, ' ').trim();
        const valKey = esAgregar ? defKey : this.normalizarTexto(valLimpio);

        let html = '';
        let encontro = false;

        if (!esAgregar && !valLimpio) {
            html += `<option value="" selected>-- Sin asignar --</option>`;
            encontro = true;
        }

        opciones.forEach(op => {
            const esSel = valKey && this.normalizarTexto(op) === valKey;
            if (esSel) encontro = true;
            html += `<option value="${this.escaparHTML(op)}" ${esSel ? 'selected' : ''}>${this.escaparHTML(op)}</option>`;
        });

        if (!esAgregar && valLimpio && !encontro) {
            html = `<option value="${this.escaparHTML(valLimpio)}" selected>${this.escaparHTML(valLimpio)} (Actual)</option>` + html;
        }

        return html;
    }

    toggleModoSeleccion() {
        this.modoSeleccion = !this.modoSeleccion;
        const btnActivar = document.getElementById('btn-activar-seleccion');
        const btnCancelar = document.getElementById('btn-cancelar-seleccion');
        const btnEnviar = document.getElementById('btn-enviar-salidas');
        const btnEnviarSat = document.getElementById('btn-enviar-satelitales');
        const btnAgregar = document.getElementById('btn-agregar-equipo');
        const thCheck = document.querySelector('th.col-check');
        const tdChecks = document.querySelectorAll('td.col-check');

        if (this.modoSeleccion) {
            if(btnActivar) btnActivar.classList.add('oculto');
            if(btnAgregar) btnAgregar.classList.add('oculto');
            if(btnCancelar) btnCancelar.classList.remove('oculto');
            if(btnEnviar) btnEnviar.classList.remove('oculto');
            if(btnEnviarSat) btnEnviarSat.classList.remove('oculto'); 
            if (thCheck) thCheck.classList.remove('oculto');
            tdChecks.forEach(td => td.classList.remove('oculto'));
        } else {
            if(btnActivar) btnActivar.classList.remove('oculto');
            if(btnAgregar) btnAgregar.classList.remove('oculto');
            if(btnCancelar) btnCancelar.classList.add('oculto');
            if(btnEnviar) btnEnviar.classList.add('oculto');
            if(btnEnviarSat) btnEnviarSat.classList.add('oculto'); 
            if (thCheck) thCheck.classList.add('oculto');
            tdChecks.forEach(td => td.classList.add('oculto'));
            
            const checkAll = document.getElementById('check-all-stock');
            if (checkAll) checkAll.checked = false;
            this.toggleTodos({checked: false});
        }
    }

    toggleTodos(checkboxMaster) {
        const checkboxes = document.querySelectorAll('.check-item');
        checkboxes.forEach(cb => cb.checked = checkboxMaster.checked);
    }

    esEquipoSatelitalPermitido(marca, modelo) {
        const norm = (t) => String(t || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toUpperCase()
            .replace(/[-_]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

        const combinado = `${norm(marca)} ${norm(modelo)}`.trim();

        // Ruptela también usa modelos "Trace" (celulares), no satelitales
        if (combinado.includes('RUPTELA')) return false;

        // Solo permitidos en Satelitales: SPOT X, TRACE, GEN4, SMARTONE C, SMARTONE C SOLAR, EDGE
        const patronesPermitidos = [
            /\bSPOT\s*X\b/,
            /\bGEN\s*4\b/,
            /\bSMART\s*ONE\s*C(\s*SOLAR)?\b/,
            /\bTRACE\b/,
            /\bEDGE\b/
        ];

        return patronesPermitidos.some(rx => rx.test(combinado));
    }

    async enviarSeleccionadosASatelitales() {
        const checkboxes = Array.from(document.querySelectorAll('.check-item:checked'));
        if (checkboxes.length === 0) return alert("⚠️ Selecciona al menos un equipo satelital.");

        const rechazados = [];
        const validos = [];

        checkboxes.forEach(cb => {
            const fila = cb.closest('tr');
            if (!fila) return;

            const marca = (fila.cells[2]?.innerText || '').trim();
            const modelo = (fila.cells[3]?.innerText || '').trim();
            const id = (fila.cells[4]?.innerText || '').trim();
            const imei = (fila.cells[5]?.innerText || '').trim();

            if (!this.esEquipoSatelitalPermitido(marca, modelo)) {
                rechazados.push(`• ${marca} ${modelo} (ID/IMEI: ${id || imei})`);
            } else {
                validos.push({ imei: cb.value, label: `${marca} ${modelo} (${imei})` });
            }
        });

        if (rechazados.length > 0) {
            alert(
                `❌ Solo se permiten estos modelos en Satelitales:\nSPOT X, TRACE, GEN4, SMARTONE C, SMARTONE C SOLAR y EDGE.\n\n` +
                `Equipos bloqueados (deben enviarse a Salidas):\n\n${rechazados.join('\n')}`
            );
            return;
        }

        const imeisSeleccionados = validos.map(v => v.imei);
        const listaVista = validos.slice(0, 6).map(v => `• ${v.label}`).join('\n');
        const extra = validos.length > 6 ? `\n...y ${validos.length - 6} más.` : '';

        if (!confirm(`🛰️ ¿Mover ${validos.length} equipo(s) a la pestaña SATELITALES?\n\n${listaVista}${extra}`)) return;

        const btn = document.getElementById('btn-enviar-satelitales');
        btn.innerText = "⏳ Moviendo..."; btn.disabled = true;
        try {
            const peticion = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ accion: "mover_a_satelitales", imeis: imeisSeleccionados })
            });
            const respuesta = await peticion.json();
            if (respuesta.success) {
                alert(`✅ ¡Éxito! ${respuesta.mensaje}`);
                this.toggleModoSeleccion();
                this.cargarDatos();
                if (window.appSatelitales) window.appSatelitales.cargarDatos();
            } else alert("❌ Error: " + respuesta.error);
        } catch (error) {
            alert("❌ Falla de red al intentar conectar.");
        }
        btn.innerHTML = "🛰️ Enviar a Satelitales"; btn.disabled = false;
    }

    async enviarSeleccionadosASalidas() {
        const checksMarcados = Array.from(document.querySelectorAll('#tbody-stock input[type="checkbox"]:checked'));
        if (checksMarcados.length === 0) {
            alert('⚠️ Selecciona al menos un equipo para enviar a Salidas.');
            return;
        }

        const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();

        const errores = [];
        const equiposValidos = [];

        checksMarcados.forEach(cb => {
            const fila = cb.closest('tr');
            if (!fila) return;

            const marca = (fila.cells[2]?.innerText || '').trim();
            const modelo = (fila.cells[3]?.innerText || '').trim();
            const id = (fila.cells[4]?.innerText || '').trim();
            const imei = (fila.cells[5]?.innerText || '').trim();
            const celdaLineaIccid = (fila.cells[6]?.innerText || '').trim();
            const tipoServ = (fila.cells[10]?.innerText || '').trim();

            const motivos = [];

            // 1. Bloqueo de satelitales permitidos
            if (this.esEquipoSatelitalPermitido(marca, modelo)) {
                motivos.push('Es satelital (debe enviarse con "🛰️ Enviar a Satelitales")');
            }

            // 2. Validar Línea (10 dígitos) e ICCID (19 dígitos) desde la celda combinada
            const bloquesNum = celdaLineaIccid.match(/\d+/g) || [];
            const tieneLinea10 = bloquesNum.some(n => n.length === 10);
            const tieneIccid19 = bloquesNum.some(n => n.length === 19);

            if (!tieneLinea10) {
                motivos.push('Línea vacía, en N/A o sin 10 dígitos numéricos');
            }
            if (!tieneIccid19) {
                motivos.push('ICCID vacío, en N/A o sin 19 dígitos numéricos');
            }

            // 3. Validar Tipo de Programación / Servicio
            const tipoNorm = norm(tipoServ);
            if (
                !tipoNorm ||
                tipoNorm === 'N/A' ||
                tipoNorm.includes('SIN PROGRAMAR') ||
                tipoNorm.includes('SIN PRORGAMAR') ||
                tipoNorm.includes('SIN PROGRAMACION') ||
                tipoNorm.includes('SIN PRGRAMACION')
            ) {
                motivos.push('Tipo de programación/servicio vacío o sin programar');
            }

            if (motivos.length > 0) {
                errores.push(`• ${marca} ${modelo} (ID: ${id || imei}):\n   - ${motivos.join('\n   - ')}`);
            } else {
                const idEnvio = (id && id !== 'S/N' && id !== 'N/A') ? id : imei;
                equiposValidos.push({ id: idEnvio, imei, marca, modelo });
            }
        });

        if (errores.length > 0) {
            alert(
                `❌ No se puede dar salida hasta corregir los siguientes equipos:\n\n` +
                errores.join('\n\n')
            );
            return;
        }

        this.equiposPendientesEnvio = equiposValidos;
        await this.abrirModalEnvioSalidas();
    }

    async abrirModalEnvioSalidas() {
        const existente = document.getElementById('modal-envio-salidas');
        if (existente) existente.remove();

        const urlApi = this.urlAppsScript || 'https://script.google.com/macros/s/AKfycbxechSb9x2TtDrI_E8egBEkGjZOOFGMXNl5UiBjB9s8n_hJwH6qGHe5aEMMENaEO39H/exec';

        // Crear modal en estado de carga
        const htmlBase = `
            <div id="modal-envio-salidas" style="position: fixed; inset: 0; background: rgba(0,0,0,0.85); z-index: 9995; display: flex; justify-content: center; align-items: center; padding: 15px;">
                <div style="background: #181818; border: 1px solid #ffb74d; border-radius: 12px; width: 100%; max-width: 560px; padding: 22px; color: #eee; box-shadow: 0 15px 45px rgba(0,0,0,0.85);">
                    <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #2e2e2e; padding-bottom: 12px; margin-bottom: 16px;">
                        <div>
                            <h3 style="margin: 0; color: #ffb74d;">📦 Enviar a Salidas (${this.equiposPendientesEnvio.length} equipo(s))</h3>
                            <small style="color: #888;">Los equipos entrarán en estado <b style="color:#00e676;">STOCK TECNICO</b></small>
                        </div>
                        <button onclick="document.getElementById('modal-envio-salidas').remove()" style="background: none; border: none; color: #aaa; font-size: 20px; cursor: pointer;">✖</button>
                    </div>
                    <div id="envio-modal-body">
                        <p style="text-align: center; color: #ffb74d; padding: 25px;">⏳ Cargando clientes y talleres/técnicos...</p>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', htmlBase);

        try {
            const resp = await fetch(urlApi, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ accion: 'obtener_catalogos_envio' })
            });
            const data = await resp.json();
            if (!data.success) throw new Error(data.error || 'Error cargando catálogos');

            this.catalogosEnvio = {
                clientes: data.clientes || [],
                tecnicos: data.tecnicos || []
            };

            const opcionesTec = this.catalogosEnvio.tecnicos.length > 0
                ? `<option value="">-- Selecciona un Taller / Técnico --</option>` +
                  this.catalogosEnvio.tecnicos.map(t =>
                      `<option value="${t.nombre.replace(/"/g, '&quot;')}">${t.nombre}${t.plaza ? ` (${t.plaza})` : ''}</option>`
                  ).join('')
                : `<option value="">-- Aún no hay técnicos registrados --</option>`;

            const mostrarNuevoPorDefecto = this.catalogosEnvio.tecnicos.length === 0;

            const body = document.getElementById('envio-modal-body');
            if (!body) return;

            body.innerHTML = `
                <div style="display: flex; flex-direction: column; gap: 14px;">
                    <!-- CLIENTE (COMBOBOX EDITABLE OPCIONAL) -->
                    <div>
                        <label style="display: block; color: #ccc; font-size: 0.82rem; margin-bottom: 5px;">
                            Cliente <span style="color:#777;">(Opcional — puede quedar vacío o en N/A)</span>:
                        </label>
                        <div style="position: relative; width: 100%;">
                            <input type="text" id="envio-cliente-input" placeholder="N/A (clic para ver clientes o escribe uno nuevo)" autocomplete="off"
                                onfocus="appStock.mostrarClientesEnvio(false)"
                                onclick="appStock.mostrarClientesEnvio(false)"
                                oninput="appStock.mostrarClientesEnvio(true)"
                                onblur="setTimeout(()=>{ const d=document.getElementById('drop-envio-cliente'); if(d) d.style.display='none'; }, 150)"
                                style="width: 100%; padding: 9px 11px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; box-sizing: border-box;">
                            <div id="drop-envio-cliente" style="display: none; position: absolute; left: 0; right: 0; top: calc(100% + 2px); max-height: 170px; overflow-y: auto; background: #141414; border: 1px solid #ffb74d; border-radius: 6px; z-index: 9999;"></div>
                        </div>
                    </div>

                    <!-- TÉCNICO / TALLER (OBLIGATORIO) -->
                    <div style="border-top: 1px dashed #333; padding-top: 12px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                            <label style="color: #ffb74d; font-size: 0.85rem; font-weight: bold;">Técnico / Taller (Obligatorio):</label>
                            <button type="button" id="btn-toggle-nuevo-tec" onclick="appStock.toggleNuevoTecnicoEnvio()"
                                style="background: rgba(66,165,245,0.15); color: #90caf9; border: 1px solid #42a5f5; padding: 4px 10px; border-radius: 5px; cursor: pointer; font-size: 0.76rem; font-weight: bold;">
                                ${mostrarNuevoPorDefecto ? '📋 Elegir de la lista' : '➕ Nuevo Taller / Técnico'}
                            </button>
                        </div>

                        <div id="bloque-select-tecnico" style="display: ${mostrarNuevoPorDefecto ? 'none' : 'block'};">
                            <select id="envio-tecnico-select" style="width: 100%; padding: 9px 11px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px;">
                                ${opcionesTec}
                            </select>
                        </div>

                        <div id="bloque-nuevo-tecnico" style="display: ${mostrarNuevoPorDefecto ? 'grid' : 'none'}; grid-template-columns: 1fr; gap: 10px; background: #121212; border: 1px solid #2c2c2c; padding: 12px; border-radius: 8px; margin-top: 6px;">
                            <div>
                                <label style="display:block; color:#aaa; font-size:0.78rem; margin-bottom:3px;">TALLER / TÉCNICO *</label>
                                <input type="text" id="envio-nuevo-nombre" placeholder="Ej. Taller Eléctrico Norte / Juan Pérez" style="width:100%; padding:8px; background:#1c1c1c; border:1px solid #444; color:#fff; border-radius:6px; box-sizing:border-box;">
                            </div>
                            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                                <div>
                                    <label style="display:block; color:#aaa; font-size:0.78rem; margin-bottom:3px;">PLAZA / CIUDAD *</label>
                                    <input type="text" id="envio-nuevo-plaza" placeholder="Ej. Tijuana, B.C." style="width:100%; padding:8px; background:#1c1c1c; border:1px solid #444; color:#fff; border-radius:6px; box-sizing:border-box;">
                                </div>
                                <div>
                                    <label style="display:block; color:#aaa; font-size:0.78rem; margin-bottom:3px;">TELÉFONO TALLER/TEC *</label>
                                    <input type="text" id="envio-nuevo-telefono" placeholder="Ej. 6641234567" style="width:100%; padding:8px; background:#1c1c1c; border:1px solid #444; color:#fff; border-radius:6px; box-sizing:border-box;">
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- BOTONES -->
                    <div style="display: flex; gap: 10px; margin-top: 8px;">
                        <button type="button" onclick="document.getElementById('modal-envio-salidas').remove()"
                            style="flex: 1; padding: 10px; background: #2b2b2b; color: #fff; border: 1px solid #444; border-radius: 6px; cursor: pointer; font-weight: bold;">
                            Cancelar
                        </button>
                        <button type="button" id="btn-confirmar-envio-salidas" onclick="appStock.confirmarEnvioASalidas()"
                            style="flex: 1.4; padding: 10px; background: #00c853; color: #000; border: none; border-radius: 6px; cursor: pointer; font-weight: bold;">
                            💾 Guardar y Enviar a Salidas
                        </button>
                    </div>
                </div>
            `;
        } catch (e) {
            const body = document.getElementById('envio-modal-body');
            if (body) body.innerHTML = `<p style="color:#ff5252; text-align:center;">❌ ${e.message}</p>`;
        }
    }

    mostrarClientesEnvio(filtrar = false) {
        const input = document.getElementById('envio-cliente-input');
        const drop = document.getElementById('drop-envio-cliente');
        if (!input || !drop) return;

        const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        const q = norm(input.value);
        let lista = ['N/A', ...(this.catalogosEnvio?.clientes || [])];

        if (filtrar && q) {
            lista = lista.filter(c => norm(c).includes(q));
        }

        if (lista.length === 0) {
            drop.innerHTML = `<div style="padding: 8px 10px; color: #888; font-size: 0.78rem; font-style: italic;">✨ "${this.escaparHTML(input.value.trim())}" se usará como cliente nuevo</div>`;
        } else {
            drop.innerHTML = lista.map(c => {
                const enc = encodeURIComponent(c).replace(/'/g, '%27');
                return `<div onmousedown="event.preventDefault(); document.getElementById('envio-cliente-input').value=decodeURIComponent('${enc}'); document.getElementById('drop-envio-cliente').style.display='none';"
                    onmouseover="this.style.background='#2a2a2a'; this.style.color='#ffb74d';"
                    onmouseout="this.style.background='transparent'; this.style.color='#eee';"
                    style="padding: 7px 10px; cursor: pointer; font-size: 0.84rem; border-bottom: 1px solid #222; color: #eee;">${this.escaparHTML(c)}</div>`;
            }).join('');
        }
        drop.style.display = 'block';
    }

    toggleNuevoTecnicoEnvio() {
        const bSel = document.getElementById('bloque-select-tecnico');
        const bNuevo = document.getElementById('bloque-nuevo-tecnico');
        const btn = document.getElementById('btn-toggle-nuevo-tec');
        if (!bSel || !bNuevo) return;

        const estaEnNuevo = bNuevo.style.display !== 'none';
        bNuevo.style.display = estaEnNuevo ? 'none' : 'grid';
        bSel.style.display = estaEnNuevo ? 'block' : 'none';
        if (btn) btn.innerText = estaEnNuevo ? '➕ Nuevo Taller / Técnico' : '📋 Elegir de la lista';
    }

    async confirmarEnvioASalidas() {
        const bNuevo = document.getElementById('bloque-nuevo-tecnico');
        const esNuevo = bNuevo && bNuevo.style.display !== 'none';

        const cliente = (document.getElementById('envio-cliente-input')?.value || '').trim() || 'N/A';
        let tecnico = '';
        let plaza = '';
        let telefono = '';

        if (esNuevo) {
            tecnico = (document.getElementById('envio-nuevo-nombre')?.value || '').trim();
            plaza = (document.getElementById('envio-nuevo-plaza')?.value || '').trim();
            telefono = (document.getElementById('envio-nuevo-telefono')?.value || '').trim();
            if (!tecnico || !plaza || !telefono) {
                alert('⚠️ Para registrar un nuevo Taller/Técnico debes llenar Nombre, Plaza/Ciudad y Teléfono.');
                return;
            }
        } else {
            tecnico = (document.getElementById('envio-tecnico-select')?.value || '').trim();
            if (!tecnico) {
                alert('⚠️ Debes seleccionar un Taller/Técnico o dar clic en "➕ Nuevo Taller / Técnico".');
                return;
            }
        }

        const btn = document.getElementById('btn-confirmar-envio-salidas');
        if (btn) { btn.innerText = '⏳ Enviando...'; btn.disabled = true; }

        const urlApi = this.urlAppsScript || 'https://script.google.com/macros/s/AKfycbxechSb9x2TtDrI_E8egBEkGjZOOFGMXNl5UiBjB9s8n_hJwH6qGHe5aEMMENaEO39H/exec';
        const usuario = window.appLogin?.obtenerUsuarioActual?.() || {};

        try {
            const resp = await fetch(urlApi, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: 'enviar_stock_a_salidas_envio',
                    ids: this.equiposPendientesEnvio.map(e => e.id),
                    cliente: cliente,
                    tecnico: tecnico,
                    plaza: plaza,
                    telefono: telefono,
                    esTecnicoNuevo: esNuevo,
                    usuarioCorreo: usuario.correo || '',
                    usuarioNombre: usuario.nombre || ''
                })
            });
            const data = await resp.json();

            if (data.success) {
                alert('✅ ' + data.mensaje);
                document.getElementById('modal-envio-salidas')?.remove();
                if (typeof this.toggleModoSeleccion === 'function') this.toggleModoSeleccion();
                if (typeof this.cargarDatos === 'function') this.cargarDatos();
                if (window.appSoporte) window.appSoporte.iniciar();
            } else {
                alert('❌ ' + data.error);
                if (btn) { btn.innerText = '💾 Guardar y Enviar a Salidas'; btn.disabled = false; }
            }
        } catch (e) {
            alert('❌ Error de red al enviar a Salidas.');
            if (btn) { btn.innerText = '💾 Guardar y Enviar a Salidas'; btn.disabled = false; }
        }
    }

    async cargarDatos() {
        if (!this.tbody) return;
        this.tbody.innerHTML = '<tr><td colspan="14" style="text-align:center; padding: 40px; color:#ffb74d; font-size:1.2rem;">⏳ Conectando con Google Sheets y descargando inventario... 📡</td></tr>';
        
        const urlInventario = `https://docs.google.com/spreadsheets/d/${this.sheetId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent('Stock')}&t=${Date.now()}`;
        
        try {
            const respuestaInv = await fetch(urlInventario);
            const textInv = await respuestaInv.text();
            const jsonInv = JSON.parse(textInv.substring(47).slice(0, -2));

            const valCelda = (c) => {
                if (!c) return '';
                if (c.f !== undefined && c.f !== null) return c.f;
                return c.v !== undefined && c.v !== null ? c.v : '';
            };
            
            this.inventarioGlobal = [];
            jsonInv.table.rows.forEach((row) => {
                if (row && row.c) {
                    let equipo = {
                        fecha: row.c[0] ? (row.c[0].f || row.c[0].v) : '',
                        marca: row.c[1] ? row.c[1].v : 'S/M',
                        modelo: row.c[2] ? row.c[2].v : 'S/M',
                        id: row.c[3] ? row.c[3].v : 'S/N',
                        imei: row.c[4] ? String(row.c[4].v).replace(/\.0$/, '').trim() : 'S/N',
                        linea: row.c[5] ? String(row.c[5].v).replace(/\.0$/, '').trim() : '',
                        iccid: row.c[6] ? String(row.c[6].v).replace(/\.0$/, '').trim() : '',
                        compania: row.c[7] ? row.c[7].v : '',
                        estado: row.c[8] ? row.c[8].v : 'SIN ESTADO',
                        ubicacion: row.c[9] ? row.c[9].v : 'NO ASIGNADA',
                        tipoServicio: String(valCelda(row.c[10])).trim(),
                        foto: row.c[11] ? row.c[11].v : '',
                        comentario: row.c[12] ? row.c[12].v : ''
                    };
                    if (equipo.imei && equipo.imei !== 'S/N') this.inventarioGlobal.push(equipo);
                }
            });
            this.datosMostrados = [...this.inventarioGlobal];
            this.renderizarTabla(this.datosMostrados);
        } catch (error) {
            this.tbody.innerHTML = `<tr><td colspan="14" style="text-align:center; color:#ff4c4c; padding: 20px;">❌ Error al descargar datos.</td></tr>`;
        }
    }

    renderizarTabla(datos) {
        if (!this.tbody) return;
        this.tbody.innerHTML = '';
        const checkAll = document.getElementById('check-all-stock');
        if(checkAll) checkAll.checked = false;

        if (datos.length === 0) {
            this.tbody.innerHTML = `<tr><td colspan="14" style="text-align:center; padding: 30px; color:#777; font-size:1.1rem;">No se encontraron equipos.</td></tr>`;
            return;
        }

        const displayCheck = this.modoSeleccion ? '' : 'oculto';

        datos.forEach(equipo => {
            let estadoMayus = String(equipo.estado).toUpperCase();
            let claseBadge = 'badge-revision';
            if (estadoMayus.includes('NUEVO') || estadoMayus.includes('DISPONIBLE')) claseBadge = 'badge-disponible';
            if (estadoMayus.includes('ASIGNADO') || estadoMayus.includes('INSTALADO') || estadoMayus.includes('USADO')) claseBadge = 'badge-asignado';

            let htmlLinea = '';
            if (equipo.linea) htmlLinea += `<div style="color: #90caf9; font-size: 0.75rem;">📞 ${equipo.linea}</div>`;
            if (equipo.iccid) htmlLinea += `<div style="color: #ccc; font-size: 0.75rem;">💳 ${equipo.iccid}</div>`;
            if (!equipo.linea && !equipo.iccid) htmlLinea = '<span style="color:#555;">N/A</span>';
            
            let htmlFoto = equipo.foto && equipo.foto.includes('http') ? `<a href="${equipo.foto}" target="_blank" style="color:#ffb74d; text-decoration:none;">📷 Ver</a>` : '<span style="color:#555;">S/F</span>';

            const fila = document.createElement('tr');
            fila.innerHTML = `
                <td class="col-check ${displayCheck}" style="text-align: center;">
                    <input type="checkbox" class="stock-checkbox check-item" value="${equipo.imei}">
                </td>
                <td style="color:#aaa;">${equipo.fecha}</td>
                <td><b style="color: #fff;">${equipo.marca}</b></td>
                <td>${equipo.modelo}</td>
                <td style="color:#aaa;">${equipo.id}</td>
                <td style="font-family: monospace; color: #ffb74d;">${equipo.imei}</td>
                <td style="font-family: monospace;">${htmlLinea}</td>
                <td>${equipo.compania}</td>
                <td><span class="stock-badge ${claseBadge}">${equipo.estado}</span></td>
                <td>${equipo.ubicacion}</td>
                <td>${equipo.tipoServicio}</td>
                <td style="max-width: 150px; overflow: hidden; text-overflow: ellipsis;" title="${this.escaparHTML(equipo.comentario)}">${this.escaparHTML(equipo.comentario)}</td>
                <td>${htmlFoto}</td>
                <td style="text-align: center;">
                    <button class="btn-stock-accion" onclick="appStock.abrirEdicion('${equipo.imei}')">✏️ Editar</button>
                </td>
            `;
            this.tbody.appendChild(fila);
        });
    }

    filtrarTabla(texto) {
        const query = texto.toLowerCase().trim();
        this.datosMostrados = this.inventarioGlobal.filter(eq =>
            Object.values(eq).some(valor => String(valor).toLowerCase().includes(query))
        );
        this.renderizarTabla(this.datosMostrados);
    }

    async sincronizarConJasper(btnObj, inputIccidId, inputLineaId, inputCompaniaId) {
        const inputIccid = document.getElementById(inputIccidId).value.trim();
        if (!inputIccid || inputIccid === 'N/A') return alert("⚠️ Escribe un ICCID válido primero.");

        btnObj.innerText = "⏳ Sincronizando...";
        btnObj.disabled = true;

        try {
            const peticion = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ accion: "consultar_jasper", iccid: inputIccid, imei: "N/A" })
            });
            const respuesta = await peticion.json();

            if (respuesta.success && respuesta.linea && respuesta.linea !== "Sin dato") {
                document.getElementById(inputLineaId).value = respuesta.linea;
                document.getElementById(inputCompaniaId).value = "TELCEL";
                alert("✅ ICCID Sincronizado con Jasper.");
            } else {
                alert("❌ No se encontró línea registrada para este ICCID en Jasper.");
            }
        } catch (error) {
            alert("❌ Falla de red al conectar con Jasper.");
        }
        btnObj.innerHTML = "🔄 Jasper";
        btnObj.disabled = false;
    }

    abrirEdicion(imei) {
        const equipo = this.inventarioGlobal.find(e => e.imei === imei);
        if (!equipo) return;
        if (document.getElementById('modal-stock')) document.getElementById('modal-stock').remove();

        const opcionesTipoProg = this.construirOpcionesTipoProgramacion(equipo.tipoServicio, false);

        const modalHTML = `
            <div id="modal-stock" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.8); z-index: 9999; display: flex; justify-content: center; align-items: center;">
                <div style="background: #1e1e1e; border: 1px solid #ffb74d; border-radius: 12px; padding: 25px; width: 600px; box-shadow: 0 10px 40px rgba(0,0,0,0.7); max-height: 90vh; overflow-y: auto;">
                    <h2 style="color: #ffb74d; margin-top: 0; margin-bottom: 5px;">Editar Equipo</h2>
                    <p style="color: #888; font-size: 0.9rem; margin-top: 0; margin-bottom: 20px;">ID Sistema: <b style="color:#fff;">${this.escaparHTML(equipo.id)}</b></p>
                    
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 15px;">
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Marca:</label><input type="text" id="mod-marca" value="${this.escaparHTML(equipo.marca)}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; box-sizing: border-box;"></div>
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Modelo:</label><input type="text" id="mod-modelo" value="${this.escaparHTML(equipo.modelo)}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; box-sizing: border-box;"></div>
                        
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">IMEI / SERIE:</label><input type="text" id="mod-imei" value="${this.escaparHTML(equipo.imei)}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #ffb74d; color: #ffb74d; font-weight: bold; border-radius: 6px; box-sizing: border-box;"></div>
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Estado:</label><input type="text" id="mod-estado" value="${this.escaparHTML(equipo.estado)}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; box-sizing: border-box;"></div>
                        
                        <div style="grid-column: span 2;">
                            <label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">ICCID Vinculado:</label>
                            <div style="display: flex; gap: 10px;">
                                <input type="text" id="mod-iccid" value="${this.escaparHTML(equipo.iccid)}" style="flex: 1; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; box-sizing: border-box;">
                                <button onclick="appStock.sincronizarConJasper(this, 'mod-iccid', 'mod-linea', 'mod-compania')" style="background: #00c853; color: #000; font-weight: bold; border: none; border-radius: 6px; padding: 0 15px; cursor: pointer; transition: 0.3s;">🔄 Jasper</button>
                            </div>
                        </div>

                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Línea (MSISDN):</label><input type="text" id="mod-linea" value="${this.escaparHTML(equipo.linea)}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; box-sizing: border-box;"></div>
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Compañía:</label><input type="text" id="mod-compania" value="${this.escaparHTML(equipo.compania)}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; box-sizing: border-box;"></div>
                        
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Ubicación / Unidad:</label><input type="text" id="mod-ubicacion" value="${this.escaparHTML(equipo.ubicacion)}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; box-sizing: border-box;"></div>
                        <div>
                            <label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Tipo de Programación:</label>
                            <select id="mod-tipo-programacion" style="width: 100%; padding: 8px; background: #111; border: 1px solid #ffb74d; color: #fff; border-radius: 6px; box-sizing: border-box;">
                                ${opcionesTipoProg}
                            </select>
                        </div>

                        <div style="grid-column: span 2;"><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Foto del Equipo (URL):</label><input type="text" id="mod-foto" value="${this.escaparHTML(equipo.foto)}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; box-sizing: border-box;"></div>
                    </div>

                    <div style="margin-bottom: 25px;"><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Comentario:</label><textarea id="mod-comentario" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; resize: vertical; min-height: 50px; box-sizing: border-box;">${this.escaparHTML(equipo.comentario)}</textarea></div>
                    
                    <div style="display: flex; justify-content: space-between; gap: 15px;">
                        <button onclick="document.getElementById('modal-stock').remove()" style="flex: 1; padding: 12px; background: #333; color: #fff; border: 1px solid #555; border-radius: 6px; cursor: pointer; font-weight:bold;">Cancelar</button>
                        <button id="btn-guardar-modal" onclick="appStock.guardarEdicion('${equipo.imei}')" style="flex: 1; padding: 12px; background: #ffb74d; color: #000; border: none; border-radius: 6px; cursor: pointer; font-weight:bold;">💾 Guardar Cambios</button>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHTML);
    }

    async guardarEdicion(imeiOriginal) {
        const btn = document.getElementById('btn-guardar-modal');
        btn.innerText = "Guardando... ⏳"; btn.disabled = true;

        const tipoProgSel = document.getElementById('mod-tipo-programacion')?.value ?? '';

        try {
            const peticion = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ 
                    accion: "editar_stock", 
                    imeiOriginal: imeiOriginal,
                    nuevoImei: document.getElementById('mod-imei').value,
                    nuevaMarca: document.getElementById('mod-marca').value,
                    nuevoModelo: document.getElementById('mod-modelo').value,
                    nuevaCompania: document.getElementById('mod-compania').value,
                    nuevaFoto: document.getElementById('mod-foto').value,
                    nuevoEstado: document.getElementById('mod-estado').value,
                    nuevaUbicacion: document.getElementById('mod-ubicacion').value,
                    nuevoIccid: document.getElementById('mod-iccid').value,
                    nuevaLinea: document.getElementById('mod-linea').value,
                    nuevoTipoProgramacion: tipoProgSel,
                    nuevoTipoServicio: tipoProgSel,
                    nuevoComentario: document.getElementById('mod-comentario').value
                })
            });
            const respuesta = await peticion.json();
            if (respuesta.success) {
                document.getElementById('modal-stock').remove();
                this.cargarDatos(); 
            } else {
                alert("❌ Error: " + respuesta.error);
                btn.innerText = "💾 Guardar Cambios"; btn.disabled = false;
            }
        } catch (error) {
            alert("❌ Falla de red al intentar conectar.");
            btn.innerText = "💾 Guardar Cambios"; btn.disabled = false;
        }
    }

    abrirAgregar() {
        if (document.getElementById('modal-stock')) document.getElementById('modal-stock').remove();

        const opcionesTipoProg = this.construirOpcionesTipoProgramacion('', true);

        const modalHTML = `
            <div id="modal-stock" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.8); z-index: 9999; display: flex; justify-content: center; align-items: center;">
                <div style="background: #1e1e1e; border: 1px solid #00e676; border-radius: 12px; padding: 25px; width: 600px; box-shadow: 0 10px 40px rgba(0,0,0,0.7); max-height: 90vh; overflow-y: auto;">
                    <h2 style="color: #00e676; margin-top: 0; margin-bottom: 5px;">➕ Agregar Nuevo Equipo</h2>
                    <p style="color: #888; font-size: 0.85rem; margin-top: 0; margin-bottom: 20px;">Llene los datos para el inventario. La fecha de entrada se asignará automáticamente.</p>
                    
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 15px;">
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">ID Equipo:</label><input type="text" id="add-id" placeholder="Ej. 12345" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; box-sizing: border-box;"></div>
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">IMEI / SERIE:</label><input type="text" id="add-imei" placeholder="Requerido" style="width: 100%; padding: 8px; background: #111; border: 1px solid #00e676; color: #00e676; font-weight: bold; border-radius: 6px; box-sizing: border-box;"></div>
                        
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Marca:</label><input type="text" id="add-marca" placeholder="Ej. TELTONIKA" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; box-sizing: border-box;"></div>
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Modelo:</label><input type="text" id="add-modelo" placeholder="Ej. FMB920" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; box-sizing: border-box;"></div>
                        
                        <div style="grid-column: span 2;">
                            <label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">ICCID Vinculado:</label>
                            <div style="display: flex; gap: 10px;">
                                <input type="text" id="add-iccid" placeholder="8952..." style="flex: 1; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; box-sizing: border-box;">
                                <button onclick="appStock.sincronizarConJasper(this, 'add-iccid', 'add-linea', 'add-compania')" style="background: #00c853; color: #000; font-weight: bold; border: none; border-radius: 6px; padding: 0 15px; cursor: pointer;">🔄 Jasper</button>
                            </div>
                        </div>

                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Línea (MSISDN):</label><input type="text" id="add-linea" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; box-sizing: border-box;"></div>
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Compañía:</label><input type="text" id="add-compania" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; box-sizing: border-box;"></div>
                        
                        <div style="grid-column: span 2;">
                            <label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Tipo de Programación:</label>
                            <select id="add-tipo-programacion" style="width: 100%; padding: 8px; background: #111; border: 1px solid #00e676; color: #fff; border-radius: 6px; box-sizing: border-box;">
                                ${opcionesTipoProg}
                            </select>
                        </div>

                        <div style="grid-column: span 2;"><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Foto del Equipo (URL):</label><input type="text" id="add-foto" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; box-sizing: border-box;"></div>
                    </div>

                    <div style="margin-bottom: 25px;"><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Comentario:</label><textarea id="add-comentario" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; resize: vertical; min-height: 50px; box-sizing: border-box;"></textarea></div>
                    
                    <div style="display: flex; justify-content: space-between; gap: 15px;">
                        <button onclick="document.getElementById('modal-stock').remove()" style="flex: 1; padding: 12px; background: #333; color: #fff; border: 1px solid #555; border-radius: 6px; cursor: pointer; font-weight:bold;">Cancelar</button>
                        <button id="btn-guardar-modal" onclick="appStock.guardarNuevoEquipo()" style="flex: 1; padding: 12px; background: #00e676; color: #000; border: none; border-radius: 6px; cursor: pointer; font-weight:bold;">➕ Agregar a Inventario</button>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHTML);
    }

    async guardarNuevoEquipo() {
        const imeiInput = document.getElementById('add-imei').value.trim();
        if (!imeiInput) return alert("⚠️ El IMEI es obligatorio para agregar un equipo.");

        const btn = document.getElementById('btn-guardar-modal');
        btn.innerText = "Agregando... ⏳"; btn.disabled = true;

        const tipoProgSel = document.getElementById('add-tipo-programacion')?.value || this.obtenerTipoProgramacionDefault();

        try {
            const peticion = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ 
                    accion: "agregar_stock", 
                    id: document.getElementById('add-id').value,
                    imei: imeiInput,
                    marca: document.getElementById('add-marca').value,
                    modelo: document.getElementById('add-modelo').value,
                    compania: document.getElementById('add-compania').value,
                    foto: document.getElementById('add-foto').value,
                    iccid: document.getElementById('add-iccid').value,
                    linea: document.getElementById('add-linea').value,
                    tipoProgramacion: tipoProgSel,
                    tipoServicio: tipoProgSel,
                    comentario: document.getElementById('add-comentario').value
                })
            });
            const respuesta = await peticion.json();
            if (respuesta.success) {
                document.getElementById('modal-stock').remove();
                this.cargarDatos(); 
                alert("✅ Equipo agregado con éxito.");
            } else {
                alert("❌ Error: " + respuesta.error);
                btn.innerText = "➕ Agregar a Inventario"; btn.disabled = false;
            }
        } catch (error) {
            alert("❌ Falla de red al intentar conectar.");
            btn.innerText = "➕ Agregar a Inventario"; btn.disabled = false;
        }
    }

    // ==========================================
    // ORDENAMIENTO DE COLUMNAS STOCK (A-Z, Z-A)
    // ==========================================
    ordenarTabla(columna, thElement) {
        if (this.sortCol === columna) {
            this.sortAsc = !this.sortAsc;
        } else {
            this.sortCol = columna;
            this.sortAsc = true;
        }

        document.querySelectorAll('#tabla-stock-id th').forEach(th => th.classList.remove('asc', 'desc'));
        if (thElement) thElement.classList.add(this.sortAsc ? 'asc' : 'desc');

        this.datosMostrados.sort((a, b) => {
            let valA = String(a[columna] || '').toLowerCase();
            let valB = String(b[columna] || '').toLowerCase();

            const dateRegex = /^(\d{2})\/(\d{2})\/(\d{4})$/;
            if (dateRegex.test(valA)) valA = valA.replace(dateRegex, '$3$2$1');
            if (dateRegex.test(valB)) valB = valB.replace(dateRegex, '$3$2$1');

            if (!isNaN(valA) && !isNaN(valB) && valA !== '' && valB !== '') {
                valA = parseFloat(valA); valB = parseFloat(valB);
            }

            if (valA < valB) return this.sortAsc ? -1 : 1;
            if (valA > valB) return this.sortAsc ? 1 : -1;
            return 0;
        });
        this.renderizarTabla(this.datosMostrados);
    }

    // ==========================================
    // FILTROS AVANZADOS STOCK
    // ==========================================
    abrirFiltrosAvanzados() {
        if (document.getElementById('modal-filtros-stock')) document.getElementById('modal-filtros-stock').remove();
        
        const marcas = [...new Set(this.inventarioGlobal.map(e => e.marca))].filter(c => c && c !== 'S/M').sort();
        const opcionesMarca = marcas.map(c => `<option value="${c}">${c}</option>`).join('');

        const modalHTML = `
            <div id="modal-filtros-stock" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.8); z-index: 9999; display: flex; justify-content: center; align-items: center;">
                <div style="background: #1e1e1e; border: 1px solid #ffb74d; border-radius: 12px; padding: 25px; width: 500px; box-shadow: 0 10px 40px rgba(0,0,0,0.7); animation: fadeIn 0.2s;">
                    <h2 style="color: #ffb74d; margin-top: 0; margin-bottom: 5px;">🔎 Filtros Avanzados (Stock)</h2>
                    
                    <div style="display: flex; flex-direction: column; gap: 15px; margin-bottom: 15px;">
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Marca:</label>
                            <select id="filtro-stock-marca" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px;">
                                <option value="">-- Todas las Marcas --</option>
                                ${opcionesMarca}
                            </select></div>
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Estado:</label>
                            <select id="filtro-stock-estado" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px;">
                                <option value="">-- Todos los Estados --</option>
                                <option value="NUEVO">NUEVO</option>
                                <option value="USADO">USADO</option>
                                <option value="DAÑADO">DAÑADO</option>
                                <option value="GARANTIA">GARANTIA</option>
                            </select></div>
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Ubicación (Ej. Oficina, Bunker):</label>
                            <input type="text" id="filtro-stock-ubi" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px;"></div>
                    </div>
                    
                    <div style="display: flex; justify-content: space-between; gap: 15px; margin-top: 25px;">
                        <button onclick="appStock.limpiarFiltrosAvanzados()" style="flex: 1; padding: 12px; background: #333; color: #fff; border: 1px solid #555; border-radius: 6px; cursor: pointer; font-weight:bold;">Limpiar y Cerrar</button>
                        <button onclick="appStock.aplicarFiltrosAvanzados()" style="flex: 1; padding: 12px; background: #ffb74d; color: #000; border: none; border-radius: 6px; cursor: pointer; font-weight:bold;">Aplicar Filtros</button>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHTML);
    }

    aplicarFiltrosAvanzados() {
        const marcaFiltro = document.getElementById('filtro-stock-marca').value.toLowerCase();
        const estadoFiltro = document.getElementById('filtro-stock-estado').value.toLowerCase();
        const ubiFiltro = document.getElementById('filtro-stock-ubi').value.toLowerCase();

        this.datosMostrados = this.inventarioGlobal.filter(eq => {
            let pasaMarca = marcaFiltro === "" || String(eq.marca).toLowerCase() === marcaFiltro;
            let pasaEstado = estadoFiltro === "" || String(eq.estado).toLowerCase() === estadoFiltro;
            let pasaUbi = ubiFiltro === "" || String(eq.ubicacion).toLowerCase().includes(ubiFiltro);
            return pasaMarca && pasaEstado && pasaUbi;
        });
        this.renderizarTabla(this.datosMostrados);
        document.getElementById('modal-filtros-stock').remove();
    }

    limpiarFiltrosAvanzados() {
        this.datosMostrados = [...this.inventarioGlobal];
        this.renderizarTabla(this.datosMostrados);
        document.getElementById('modal-filtros-stock').remove();
    }
}

// INICIALIZACIÓN
document.addEventListener('DOMContentLoaded', () => { 
    window.appStock = new ControlInventario(); 
});
