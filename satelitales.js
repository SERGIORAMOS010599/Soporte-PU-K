// js/satelitales.js

class InventarioSatelital {
    constructor() {
        this.tbody = document.getElementById('tbody-satelitales');
        this.inventario = [];
        this.datosMostrados = [];
        this.sheetId = '1JpRyU-cFuGpmZpfuTil7FicbyFUrX3GS_nMUZLSUKKM';
        this.urlAppsScript = 'https://script.google.com/macros/s/AKfycbxechSb9x2TtDrI_E8egBEkGjZOOFGMXNl5UiBjB9s8n_hJwH6qGHe5aEMMENaEO39H/exec';

        this.modoSeleccion = false;
        this.modoEdicionTabla = false;
        this.cambiosTabla = {};
        this.sortCol = '';
        this.sortAsc = true;
        this.textoBusqueda = '';
        this.filtrosAvanzados = {
            cliente: '',
            estado: '',
            fechaInicio: '',
            fechaFin: ''
        };

        this.modelosCatalogo = [
            'SMARTONE C',
            'SMARTONE SOLAR',
            'SPOT TRACE',
            'SPOT GEN4',
            'SPOT X',
            'EDGE',
            'OTRO'
        ];

        this.cargarDatos();
    }

    // --- UTILIDADES DE FECHA ---
    toISODate(fechaStr) {
        if (!fechaStr) return '';
        const str = String(fechaStr).trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
        const partes = str.split('/');
        if (partes.length === 3) {
            return `${partes[2]}-${partes[1].padStart(2, '0')}-${partes[0].padStart(2, '0')}`;
        }
        return '';
    }

    formatFechaISOaDMY(fechaISO) {
        if (!fechaISO) return '';
        const [year, month, day] = String(fechaISO).split('-');
        if (!year || !month || !day) return '';
        return `${day}/${month}/${year}`;
    }

    // --- LÓGICA DE SELECCIÓN + CONTADOR ---
    toggleModoSeleccion() {
        if (this.modoEdicionTabla) {
            this.toggleModoEdicionTabla();
        }

        this.modoSeleccion = !this.modoSeleccion;

        const btnActivar = document.getElementById('btn-activar-sat-seleccion');
        const btnCancelar = document.getElementById('btn-cancelar-sat-seleccion');
        const btnEnviar = document.getElementById('btn-enviar-sat-stock');
        const btnAgregar = document.getElementById('btn-agregar-satelital');
        const btnEditarTabla = document.getElementById('btn-editar-tabla-sat');
        const badgeContador = document.getElementById('contador-seleccion-sat');

        const thCheck = document.querySelector('th.col-check-sat');
        const tdChecks = document.querySelectorAll('td.col-check-sat');

        if (this.modoSeleccion) {
            if (btnActivar) btnActivar.classList.add('oculto');
            if (btnAgregar) btnAgregar.classList.add('oculto');
            if (btnEditarTabla) btnEditarTabla.classList.add('oculto');
            if (btnCancelar) btnCancelar.classList.remove('oculto');
            if (btnEnviar) btnEnviar.classList.remove('oculto');
            if (badgeContador) badgeContador.classList.remove('oculto');
            if (thCheck) thCheck.classList.remove('oculto');
            tdChecks.forEach(td => td.classList.remove('oculto'));
            this.actualizarContadorSeleccion();
        } else {
            if (btnActivar) btnActivar.classList.remove('oculto');
            if (btnAgregar) btnAgregar.classList.remove('oculto');
            if (btnEditarTabla) btnEditarTabla.classList.remove('oculto');
            if (btnCancelar) btnCancelar.classList.add('oculto');
            if (btnEnviar) btnEnviar.classList.add('oculto');
            if (badgeContador) badgeContador.classList.add('oculto');
            if (thCheck) thCheck.classList.add('oculto');
            tdChecks.forEach(td => td.classList.add('oculto'));

            const checkAll = document.getElementById('check-all-sat');
            if (checkAll) checkAll.checked = false;
            this.toggleTodos({ checked: false });
        }
    }

    toggleTodos(checkboxMaster) {
        const checkboxes = document.querySelectorAll('.check-item-sat');
        checkboxes.forEach(cb => cb.checked = checkboxMaster.checked);
        this.actualizarContadorSeleccion();
    }

    actualizarContadorSeleccion() {
        const checkboxes = document.querySelectorAll('.check-item-sat');
        const seleccionados = document.querySelectorAll('.check-item-sat:checked').length;

        const badge = document.getElementById('contador-seleccion-sat');
        if (badge) {
            badge.innerText = seleccionados === 1 ? '1 seleccionado' : `${seleccionados} seleccionados`;
        }

        const btnEnviar = document.getElementById('btn-enviar-sat-stock');
        if (btnEnviar && !btnEnviar.disabled) {
            btnEnviar.innerHTML = seleccionados > 0
                ? `📦 Enviar a Stock (${seleccionados})`
                : '📦 Enviar a Stock';
        }

        const checkAll = document.getElementById('check-all-sat');
        if (checkAll && checkboxes.length > 0) {
            checkAll.checked = seleccionados === checkboxes.length;
        }
    }

    // --- MODO EDICIÓN DIRECTA DE TABLA ---
    toggleModoEdicionTabla() {
        if (this.modoSeleccion) {
            this.toggleModoSeleccion();
        }

        this.modoEdicionTabla = !this.modoEdicionTabla;
        this.cambiosTabla = {};

        const btnEditar = document.getElementById('btn-editar-tabla-sat');
        const btnCancelar = document.getElementById('btn-cancelar-tabla-sat');
        const btnGuardar = document.getElementById('btn-guardar-tabla-sat');
        const btnAgregar = document.getElementById('btn-agregar-satelital');
        const btnSeleccion = document.getElementById('btn-activar-sat-seleccion');

        if (this.modoEdicionTabla) {
            if (btnEditar) btnEditar.classList.add('oculto');
            if (btnAgregar) btnAgregar.classList.add('oculto');
            if (btnSeleccion) btnSeleccion.classList.add('oculto');
            if (btnCancelar) btnCancelar.classList.remove('oculto');
            if (btnGuardar) {
                btnGuardar.classList.remove('oculto');
                btnGuardar.innerText = '💾 Guardar Cambios (0)';
                btnGuardar.disabled = false;
            }
        } else {
            if (btnEditar) btnEditar.classList.remove('oculto');
            if (btnAgregar) btnAgregar.classList.remove('oculto');
            if (btnSeleccion) btnSeleccion.classList.remove('oculto');
            if (btnCancelar) btnCancelar.classList.add('oculto');
            if (btnGuardar) btnGuardar.classList.add('oculto');
        }

        this.renderizarTabla(this.datosMostrados);
    }

    marcarCambioFila(esn, campo, valor, elemento) {
        if (!this.cambiosTabla[esn]) {
            this.cambiosTabla[esn] = { esnOriginal: esn };
        }

        if (campo === 'fechaAct' || campo === 'fechaVen' || campo === 'fechaBaja') {
            this.cambiosTabla[esn][campo] = this.formatFechaISOaDMY(valor);
        } else {
            this.cambiosTabla[esn][campo] = valor;
        }

        const fila = elemento ? elemento.closest('tr') : null;
        if (fila) {
            fila.style.background = 'rgba(255, 183, 77, 0.10)';
            fila.style.outline = '1px solid rgba(255, 183, 77, 0.45)';
        }

        const totalModificados = Object.keys(this.cambiosTabla).length;
        const btnGuardar = document.getElementById('btn-guardar-tabla-sat');
        if (btnGuardar) {
            btnGuardar.innerText = `💾 Guardar Cambios (${totalModificados})`;
        }
    }

    async guardarEdicionTabla() {
        const listaCambios = Object.values(this.cambiosTabla);
        if (listaCambios.length === 0) {
            alert('ℹ️ No has modificado ninguna celda todavía.');
            return;
        }

        if (!confirm(`💾 ¿Guardar cambios en ${listaCambios.length} equipo(s) satelital(es)?`)) return;

        const btn = document.getElementById('btn-guardar-tabla-sat');
        if (btn) {
            btn.innerText = '⏳ Guardando...';
            btn.disabled = true;
        }

        try {
            const peticion = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: 'editar_satelitales_masivo',
                    cambios: listaCambios
                })
            });
            const respuesta = await peticion.json();

            if (respuesta.success) {
                alert(`✅ ${respuesta.mensaje}`);
                this.toggleModoEdicionTabla();
                this.cargarDatos();
            } else {
                alert('❌ Error: ' + respuesta.error);
                if (btn) {
                    btn.innerText = `💾 Guardar Cambios (${listaCambios.length})`;
                    btn.disabled = false;
                }
            }
        } catch (error) {
            alert('❌ Falla de red al intentar guardar los cambios.');
            if (btn) {
                btn.innerText = `💾 Guardar Cambios (${listaCambios.length})`;
                btn.disabled = false;
            }
        }
    }

    async cargarDatos() {
        if (!this.tbody) return;
        this.tbody.innerHTML = '<tr><td colspan="13" style="text-align:center; padding: 40px; color:#ffb74d; font-size:1.2rem;">⏳ Conectando satélites y descargando inventario... 📡</td></tr>';

        const urlSatelitales = `https://docs.google.com/spreadsheets/d/${this.sheetId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent('Satelitales')}`;

        try {
            const respuesta = await fetch(urlSatelitales);
            const texto = await respuesta.text();
            const json = JSON.parse(texto.substring(47).slice(0, -2));

            this.inventario = [];

            json.table.rows.forEach(row => {
                if (row && row.c) {
                    const val = (col) => row.c[col] ? (row.c[col].f || row.c[col].v) : '';
                    let equipo = {
                        esn: String(val(0)).replace(/\.0$/, '').trim(),
                        codigoAuth: val(1),
                        modelo: val(2),
                        cliente: val(3),
                        fechaAct: val(4),
                        fechaVen: val(5),
                        fechaBaja: val(6),
                        meses: val(7),
                        renovaciones: val(8),
                        estado: val(9),
                        firmware: val(10)
                    };
                    if (equipo.esn && equipo.esn !== 'null' && equipo.esn !== '') {
                        this.inventario.push(equipo);
                    }
                }
            });

            // Sincronizar con el buscador global antes de renderizar
            const buscador = document.getElementById('buscador-global');
            if (buscador) {
                this.textoBusqueda = buscador.value || '';
            }

            this.aplicarFiltrosYRenderizar();
        } catch (error) {
            console.error(error);
            this.tbody.innerHTML = `<tr><td colspan="13" style="text-align:center; color:#ff4c4c; padding: 20px;">❌ Error al descargar datos.</td></tr>`;
        }
    }

    // --- MOTOR UNIFICADO: FILTROS AVANZADOS + BUSCADOR GLOBAL + ORDEN ---
    aplicarFiltrosYRenderizar() {
        const clienteFiltro = String(this.filtrosAvanzados.cliente || '').toLowerCase();
        const estadoFiltro = String(this.filtrosAvanzados.estado || '').toLowerCase();
        const fechaInicio = this.filtrosAvanzados.fechaInicio || '';
        const fechaFin = this.filtrosAvanzados.fechaFin || '';
        const query = String(this.textoBusqueda || '').toLowerCase().trim();
        const dateRegex = /^(\d{2})\/(\d{2})\/(\d{4})$/;

        this.datosMostrados = this.inventario.filter(eq => {
            const pasaCliente = clienteFiltro === '' || String(eq.cliente).toLowerCase() === clienteFiltro;
            const pasaEstado = estadoFiltro === '' || String(eq.estado).toLowerCase() === estadoFiltro;

            let pasaFecha = true;
            if (fechaInicio || fechaFin) {
                if (dateRegex.test(eq.fechaVen)) {
                    const isoVen = eq.fechaVen.replace(dateRegex, '$3-$2-$1');
                    if (fechaInicio && isoVen < fechaInicio) pasaFecha = false;
                    if (fechaFin && isoVen > fechaFin) pasaFecha = false;
                } else {
                    pasaFecha = false;
                }
            }

            const pasaBusqueda = query === '' || Object.values(eq).some(valor =>
                String(valor).toLowerCase().includes(query)
            );

            return pasaCliente && pasaEstado && pasaFecha && pasaBusqueda;
        });

        if (this.sortCol) {
            this.aplicarOrden();
        }

        this.renderizarTabla(this.datosMostrados);
    }

    aplicarOrden() {
        const columna = this.sortCol;
        if (!columna) return;

        const dateRegex = /^(\d{2})\/(\d{2})\/(\d{4})$/;
        this.datosMostrados.sort((a, b) => {
            let valA = String(a[columna] || '').toLowerCase();
            let valB = String(b[columna] || '').toLowerCase();

            if (dateRegex.test(valA)) valA = valA.replace(dateRegex, '$3$2$1');
            if (dateRegex.test(valB)) valB = valB.replace(dateRegex, '$3$2$1');

            if (!isNaN(valA) && !isNaN(valB) && valA !== '' && valB !== '') {
                valA = parseFloat(valA);
                valB = parseFloat(valB);
            }

            if (valA < valB) return this.sortAsc ? -1 : 1;
            if (valA > valB) return this.sortAsc ? 1 : -1;
            return 0;
        });
    }

    renderizarTabla(datos) {
        if (!this.tbody) return;
        this.tbody.innerHTML = '';

        if (datos.length === 0) {
            this.tbody.innerHTML = `<tr><td colspan="13" style="text-align:center; padding: 30px; color:#777; font-size:1.1rem;">No se encontraron equipos satelitales.</td></tr>`;
            if (this.modoSeleccion) this.actualizarContadorSeleccion();
            return;
        }

        const displayCheck = this.modoSeleccion ? '' : 'oculto';
        const inputStyle = 'width: 100%; min-width: 75px; padding: 5px 6px; background: #111; border: 1px solid #444; color: #fff; border-radius: 4px; font-size: 0.82rem; box-sizing: border-box;';
        const dateStyle = inputStyle + ' color-scheme: dark; min-width: 122px;';

        datos.forEach(eq => {
            const fila = document.createElement('tr');

            if (this.modoEdicionTabla) {
                const pendiente = this.cambiosTabla[eq.esn] || {};
                const authVal = pendiente.codigoAuth !== undefined ? pendiente.codigoAuth : eq.codigoAuth;
                const modeloVal = pendiente.modelo !== undefined ? pendiente.modelo : eq.modelo;
                const clienteVal = pendiente.cliente !== undefined ? pendiente.cliente : eq.cliente;
                const fActISO = this.toISODate(pendiente.fechaAct !== undefined ? pendiente.fechaAct : eq.fechaAct);
                const fVenISO = this.toISODate(pendiente.fechaVen !== undefined ? pendiente.fechaVen : eq.fechaVen);
                const fBajaISO = this.toISODate(pendiente.fechaBaja !== undefined ? pendiente.fechaBaja : eq.fechaBaja);
                const mesesVal = pendiente.meses !== undefined ? pendiente.meses : eq.meses;
                const renovVal = pendiente.renovaciones !== undefined ? pendiente.renovaciones : eq.renovaciones;
                const estadoVal = String(pendiente.estado !== undefined ? pendiente.estado : eq.estado).toUpperCase();
                const firmVal = pendiente.firmware !== undefined ? pendiente.firmware : eq.firmware;

                if (this.cambiosTabla[eq.esn]) {
                    fila.style.background = 'rgba(255, 183, 77, 0.10)';
                    fila.style.outline = '1px solid rgba(255, 183, 77, 0.45)';
                }

                const opcionesModelo = [...this.modelosCatalogo];
                if (modeloVal && !opcionesModelo.includes(modeloVal)) {
                    opcionesModelo.unshift(modeloVal);
                }
                const htmlModelos = opcionesModelo.map(m =>
                    `<option value="${m}" ${m === modeloVal ? 'selected' : ''}>${m}</option>`
                ).join('');

                fila.innerHTML = `
                    <td class="col-check-sat oculto"></td>
                    <td style="font-family: monospace; color: #ffb74d; font-weight: bold; white-space: nowrap;">${eq.esn}</td>
                    <td><input type="text" value="${authVal}" style="${inputStyle}" onchange="appSatelitales.marcarCambioFila('${eq.esn}', 'codigoAuth', this.value, this)"></td>
                    <td>
                        <select style="${inputStyle} min-width: 115px;" onchange="appSatelitales.marcarCambioFila('${eq.esn}', 'modelo', this.value, this)">
                            ${htmlModelos}
                        </select>
                    </td>
                    <td><input type="text" value="${clienteVal}" style="${inputStyle} min-width: 140px;" onchange="appSatelitales.marcarCambioFila('${eq.esn}', 'cliente', this.value, this)"></td>
                    <td><input type="date" value="${fActISO}" style="${dateStyle}" onchange="appSatelitales.marcarCambioFila('${eq.esn}', 'fechaAct', this.value, this)"></td>
                    <td><input type="date" value="${fVenISO}" style="${dateStyle} color: #ffb74d;" onchange="appSatelitales.marcarCambioFila('${eq.esn}', 'fechaVen', this.value, this)"></td>
                    <td><input type="date" value="${fBajaISO}" style="${dateStyle}" onchange="appSatelitales.marcarCambioFila('${eq.esn}', 'fechaBaja', this.value, this)"></td>
                    <td><input type="text" value="${mesesVal}" style="${inputStyle} min-width: 50px; text-align: center;" onchange="appSatelitales.marcarCambioFila('${eq.esn}', 'meses', this.value, this)"></td>
                    <td><input type="text" value="${renovVal}" style="${inputStyle} min-width: 50px; text-align: center;" onchange="appSatelitales.marcarCambioFila('${eq.esn}', 'renovaciones', this.value, this)"></td>
                    <td>
                        <select style="${inputStyle} min-width: 105px;" onchange="appSatelitales.marcarCambioFila('${eq.esn}', 'estado', this.value, this)">
                            <option value="NUEVO" ${estadoVal === 'NUEVO' ? 'selected' : ''}>NUEVO</option>
                            <option value="ACTIVO" ${estadoVal === 'ACTIVO' ? 'selected' : ''}>ACTIVO</option>
                            <option value="BAJA" ${estadoVal === 'BAJA' ? 'selected' : ''}>BAJA</option>
                            <option value="SUSPENDIDO" ${estadoVal === 'SUSPENDIDO' ? 'selected' : ''}>SUSPENDIDO</option>
                        </select>
                    </td>
                    <td><input type="text" value="${firmVal}" style="${inputStyle} min-width: 85px;" onchange="appSatelitales.marcarCambioFila('${eq.esn}', 'firmware', this.value, this)"></td>
                    <td style="text-align: center; color: #ffb74d; font-size: 0.78rem;">Editando</td>
                `;
            } else {
                let estadoMayus = String(eq.estado).toUpperCase();
                let claseBadge = 'badge-revision';
                if (estadoMayus.includes('ACTIVO') || estadoMayus.includes('NUEVO')) claseBadge = 'badge-disponible';
                if (estadoMayus.includes('SUSPENDIDO') || estadoMayus.includes('BAJA')) claseBadge = 'badge-asignado';

                fila.innerHTML = `
                    <td class="col-check-sat ${displayCheck}" style="text-align: center;">
                        <input type="checkbox" class="stock-checkbox check-item-sat" value="${eq.esn}" onchange="appSatelitales.actualizarContadorSeleccion()">
                    </td>
                    <td style="font-family: monospace; color: #ffb74d; font-weight: bold; font-size: 1rem;">${eq.esn}</td>
                    <td style="font-family: monospace; color: #fff;">${eq.codigoAuth}</td>
                    <td>${eq.modelo}</td>
                    <td style="font-weight: bold;">${eq.cliente}</td>
                    <td>${eq.fechaAct}</td>
                    <td style="color: #ffb74d;">${eq.fechaVen}</td>
                    <td>${eq.fechaBaja}</td>
                    <td style="text-align: center;">${eq.meses}</td>
                    <td style="text-align: center;">${eq.renovaciones}</td>
                    <td><span class="satelitales-badge ${claseBadge}">${eq.estado}</span></td>
                    <td>${eq.firmware}</td>
                    <td style="text-align: center;">
                        <button class="btn-stock-accion" onclick="appSatelitales.abrirEdicion('${eq.esn}')">✏️ Editar</button>
                    </td>
                `;
            }

            this.tbody.appendChild(fila);
        });

        if (this.modoSeleccion) {
            this.actualizarContadorSeleccion();
        }
    }

    filtrarTabla(texto) {
        this.textoBusqueda = texto || '';
        this.aplicarFiltrosYRenderizar();
    }

    // --- ACCIÓN DE ENVIAR A STOCK ---
    async enviarSeleccionadosAStock() {
        const checkboxes = document.querySelectorAll('.check-item-sat:checked');
        if (checkboxes.length === 0) return alert("⚠️ Selecciona al menos un equipo satelital.");

        const esnsSeleccionados = Array.from(checkboxes).map(cb => cb.value);
        if (!confirm(`📦 ¿Mover ${esnsSeleccionados.length} satelital(es) de regreso al Stock General?`)) return;

        const btn = document.getElementById('btn-enviar-sat-stock');
        btn.innerText = "⏳ Moviendo..."; btn.disabled = true;

        try {
            const peticion = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ accion: "mover_satelital_a_stock", esns: esnsSeleccionados })
            });
            const respuesta = await peticion.json();

            if (respuesta.success) {
                alert(`✅ ¡Éxito! ${respuesta.mensaje}`);
                this.toggleModoSeleccion();
                this.cargarDatos();
                if (window.appStock) window.appStock.cargarDatos();
            } else {
                alert("❌ Error: " + respuesta.error);
            }
        } catch (error) {
            alert("❌ Falla de red al intentar conectar.");
        }
        btn.innerHTML = "📦 Enviar a Stock"; btn.disabled = false;
        this.actualizarContadorSeleccion();
    }

    // --- MODALES ---
    abrirAgregar() {
        if (document.getElementById('modal-satelital')) document.getElementById('modal-satelital').remove();

        const modalHTML = `
            <div id="modal-satelital" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.8); z-index: 9999; display: flex; justify-content: center; align-items: center;">
                <div style="background: #1e1e1e; border: 1px solid #00e676; border-radius: 12px; padding: 25px; width: 600px; box-shadow: 0 10px 40px rgba(0,0,0,0.7); max-height: 90vh; overflow-y: auto;">
                    <h2 style="color: #00e676; margin-top: 0; margin-bottom: 5px;">➕ Agregar Satelital</h2>
                    <p style="color: #888; font-size: 0.85rem; margin-top: 0; margin-bottom: 20px;">Llene los datos básicos del equipo.</p>
                    
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 15px;">
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">ESN (IMEI):</label>
                             <input type="text" id="add-sat-esn" placeholder="Requerido" style="width: 100%; padding: 8px; background: #111; border: 1px solid #00e676; color: #00e676; font-weight: bold; border-radius: 6px;"></div>
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Código Autenticación:</label>
                             <input type="text" id="add-sat-auth" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px;"></div>
                        
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Modelo:</label>
                             <select id="add-sat-modelo" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px;">
                                ${this.modelosCatalogo.map(m => `<option value="${m}">${m}</option>`).join('')}
                             </select></div>
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Estado:</label>
                             <select id="add-sat-estado" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px;">
                                <option value="ACTIVO">ACTIVO</option>
                                <option value="BAJA">BAJA</option>
                                <option value="SUSPENDIDO">SUSPENDIDO</option>
                             </select></div>
                        
                        <div style="grid-column: span 2;"><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Cliente:</label>
                             <input type="text" id="add-sat-cliente" placeholder="Nombre o Sin Asignar" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px;"></div>

                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Fecha Activación:</label>
                             <input type="date" id="add-sat-fAct" onchange="appSatelitales.calcularVencimientoAlta('add-sat-fAct', 'add-sat-fVen')" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; color-scheme: dark;"></div>
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Vencimiento (Alta):</label>
                             <input type="date" id="add-sat-fVen" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #00e676; border-radius: 6px; color-scheme: dark;"></div>
                    </div>
                    
                    <div style="display: flex; justify-content: space-between; gap: 15px; margin-top: 25px;">
                        <button onclick="document.getElementById('modal-satelital').remove()" style="flex: 1; padding: 12px; background: #333; color: #fff; border: 1px solid #555; border-radius: 6px; cursor: pointer; font-weight:bold;">Cancelar</button>
                        <button id="btn-agregar-satelital-modal" onclick="appSatelitales.guardarNuevoEquipo()" style="flex: 1; padding: 12px; background: #00e676; color: #000; border: none; border-radius: 6px; cursor: pointer; font-weight:bold;">➕ Agregar a Inventario</button>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHTML);
    }

    async guardarNuevoEquipo() {
        const esnInput = document.getElementById('add-sat-esn').value.trim();
        if (!esnInput) return alert("⚠️ El ESN (IMEI) es obligatorio.");

        const fActVal = document.getElementById('add-sat-fAct').value;
        const fVenVal = document.getElementById('add-sat-fVen').value;

        const btn = document.getElementById('btn-agregar-satelital-modal');
        btn.innerText = "Agregando... ⏳"; btn.disabled = true;
        try {
            const peticion = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: "agregar_satelital",
                    esn: esnInput,
                    auth: document.getElementById('add-sat-auth').value,
                    modelo: document.getElementById('add-sat-modelo').value,
                    cliente: document.getElementById('add-sat-cliente').value,
                    estado: document.getElementById('add-sat-estado').value,
                    fechaAct: this.formatFechaISOaDMY(fActVal),
                    fechaVen: this.formatFechaISOaDMY(fVenVal)
                })
            });
            const respuesta = await peticion.json();
            if (respuesta.success) {
                document.getElementById('modal-satelital').remove();
                this.cargarDatos();
                alert("✅ Equipo Satelital agregado con éxito.");
            } else {
                alert("❌ Error: " + respuesta.error);
                btn.innerText = "➕ Agregar a Inventario"; btn.disabled = false;
            }
        } catch (error) {
            alert("❌ Falla de red al intentar conectar.");
            btn.innerText = "➕ Agregar a Inventario"; btn.disabled = false;
        }
    }

    abrirEdicion(esn) {
        const equipo = this.inventario.find(e => e.esn === esn);
        if (!equipo) return;

        if (document.getElementById('modal-satelital')) document.getElementById('modal-satelital').remove();

        const fActISO = this.toISODate(equipo.fechaAct);
        const fVenISO = this.toISODate(equipo.fechaVen);
        const fBajaISO = this.toISODate(equipo.fechaBaja);

        const opcionesModelo = [...this.modelosCatalogo];
        if (equipo.modelo && !opcionesModelo.includes(equipo.modelo)) {
            opcionesModelo.unshift(equipo.modelo);
        }

        const modalHTML = `
            <div id="modal-satelital" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.8); z-index: 9999; display: flex; justify-content: center; align-items: center;">
                <div style="background: #1e1e1e; border: 1px solid #ffb74d; border-radius: 12px; padding: 25px; width: 600px; box-shadow: 0 10px 40px rgba(0,0,0,0.7); max-height: 90vh; overflow-y: auto;">
                    <h2 style="color: #ffb74d; margin-top: 0; margin-bottom: 5px;">Editar Satelital</h2>
                    <p style="color: #888; font-size: 0.9rem; margin-top: 0; margin-bottom: 20px;">ESN Original: <b style="color:#fff;">${equipo.esn}</b></p>
                    
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 15px;">
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">ESN (IMEI):</label>
                             <input type="text" id="sat-esn" value="${equipo.esn}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #ffb74d; font-weight: bold; border-radius: 6px;"></div>
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Código Autenticación:</label>
                             <input type="text" id="sat-auth" value="${equipo.codigoAuth}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px;"></div>
                        
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Modelo:</label>
                             <select id="sat-modelo" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px;">
                                ${opcionesModelo.map(m => `<option value="${m}" ${m === equipo.modelo ? 'selected' : ''}>${m}</option>`).join('')}
                             </select></div>
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Estado:</label>
                             <select id="sat-estado" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px;">
                                <option value="NUEVO" ${equipo.estado.toUpperCase() === 'NUEVO' ? 'selected' : ''}>NUEVO</option>
                                <option value="ACTIVO" ${equipo.estado.toUpperCase() === 'ACTIVO' ? 'selected' : ''}>ACTIVO</option>
                                <option value="BAJA" ${equipo.estado.toUpperCase() === 'BAJA' ? 'selected' : ''}>BAJA</option>
                                <option value="SUSPENDIDO" ${equipo.estado.toUpperCase() === 'SUSPENDIDO' ? 'selected' : ''}>SUSPENDIDO</option>
                             </select></div>
                        
                        <div style="grid-column: span 2;"><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Cliente:</label>
                             <input type="text" id="sat-cliente" value="${equipo.cliente}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px;"></div>
                        
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Fecha Activación:</label>
                             <input type="date" id="sat-fAct" value="${fActISO}" onchange="appSatelitales.calcularVencimientoAlta('sat-fAct', 'sat-fVen')" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; color-scheme: dark;"></div>
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Fecha Vencimiento:</label>
                             <input type="date" id="sat-fVen" value="${fVenISO}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #ffb74d; border-radius: 6px; color-scheme: dark;"></div>
                        
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Fecha Baja:</label>
                             <input type="date" id="sat-fBaja" value="${fBajaISO}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; color-scheme: dark;"></div>
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Meses Activo:</label>
                             <input type="text" id="sat-meses" value="${equipo.meses}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px;"></div>
                        
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Renovaciones (Plan):</label>
                             <input type="text" id="sat-renovaciones" value="${equipo.renovaciones}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px;"></div>
                        <div><label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Prog. / Firmware:</label>
                             <input type="text" id="sat-firmware" value="${equipo.firmware}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px;"></div>
                    </div>
                    
                    <div style="display: flex; justify-content: space-between; gap: 15px; margin-top: 25px;">
                        <button onclick="document.getElementById('modal-satelital').remove()" style="flex: 1; padding: 12px; background: #333; color: #fff; border: 1px solid #555; border-radius: 6px; cursor: pointer; font-weight:bold;">Cancelar</button>
                        <button id="btn-guardar-sat-edit" onclick="appSatelitales.guardarEdicion('${equipo.esn}')" style="flex: 1; padding: 12px; background: #ffb74d; color: #000; border: none; border-radius: 6px; cursor: pointer; font-weight:bold;">💾 Guardar Cambios</button>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHTML);
    }

    async guardarEdicion(esnOriginal) {
        const btn = document.getElementById('btn-guardar-sat-edit');
        btn.innerText = "Guardando... ⏳"; btn.disabled = true;

        try {
            const peticion = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: "editar_satelital",
                    esnOriginal: esnOriginal,
                    nuevoEsn: document.getElementById('sat-esn').value,
                    nuevoAuth: document.getElementById('sat-auth').value,
                    nuevoModelo: document.getElementById('sat-modelo').value,
                    nuevoCliente: document.getElementById('sat-cliente').value,
                    nuevaFechaAct: this.formatFechaISOaDMY(document.getElementById('sat-fAct').value),
                    nuevaFechaVen: this.formatFechaISOaDMY(document.getElementById('sat-fVen').value),
                    nuevaFechaBaja: this.formatFechaISOaDMY(document.getElementById('sat-fBaja').value),
                    nuevosMeses: document.getElementById('sat-meses').value,
                    nuevasRenovaciones: document.getElementById('sat-renovaciones').value,
                    nuevoEstado: document.getElementById('sat-estado').value,
                    nuevoFirmware: document.getElementById('sat-firmware').value
                })
            });
            const respuesta = await peticion.json();
            if (respuesta.success) {
                document.getElementById('modal-satelital').remove();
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

    // --- LÓGICA AUTOMÁTICA DE FECHAS ---
    calcularVencimientoAlta(idAct, idVen) {
        const fechaActVal = document.getElementById(idAct).value;
        if (!fechaActVal) return;

        const fechaAct = new Date(fechaActVal);
        fechaAct.setMonth(fechaAct.getMonth() + 1);

        const year = fechaAct.getFullYear();
        const month = String(fechaAct.getMonth() + 1).padStart(2, '0');
        const day = String(fechaAct.getDate()).padStart(2, '0');

        document.getElementById(idVen).value = `${year}-${month}-${day}`;
    }

    // ==========================================
    // ORDENAMIENTO DE COLUMNAS (A-Z, Z-A)
    // ==========================================
    ordenarTabla(columna, thElement) {
        if (this.sortCol === columna) {
            this.sortAsc = !this.sortAsc;
        } else {
            this.sortCol = columna;
            this.sortAsc = true;
        }

        document.querySelectorAll('#tabla-satelitales-id th').forEach(th => {
            th.classList.remove('asc', 'desc');
        });
        if (thElement) thElement.classList.add(this.sortAsc ? 'asc' : 'desc');

        this.aplicarOrden();
        this.renderizarTabla(this.datosMostrados);
    }

    // ==========================================
    // FILTROS AVANZADOS (CLIENTES, ESTADOS, FECHAS)
    // ==========================================
    abrirFiltrosAvanzados() {
        if (document.getElementById('modal-filtros-sat')) document.getElementById('modal-filtros-sat').remove();

        const clientes = [...new Set(this.inventario.map(e => e.cliente))].filter(c => c && c !== 'Sin Asignar').sort();
        const opcionesCliente = clientes.map(c =>
            `<option value="${c}" ${this.filtrosAvanzados.cliente === c ? 'selected' : ''}>${c}</option>`
        ).join('');

        const f = this.filtrosAvanzados;

        const modalHTML = `
            <div id="modal-filtros-sat" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.8); z-index: 9999; display: flex; justify-content: center; align-items: center;">
                <div style="background: #1e1e1e; border: 1px solid #64b5f6; border-radius: 12px; padding: 25px; width: 500px; box-shadow: 0 10px 40px rgba(0,0,0,0.7); animation: fadeIn 0.2s;">
                    <h2 style="color: #64b5f6; margin-top: 0; margin-bottom: 5px;">🔎 Filtros Avanzados</h2>
                    <p style="color: #888; font-size: 0.85rem; margin-top: 0; margin-bottom: 20px;">Filtre los equipos satelitales.</p>
                    
                    <div style="display: flex; flex-direction: column; gap: 15px; margin-bottom: 15px;">
                        <div>
                            <label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Cliente Específico:</label>
                            <select id="filtro-cliente" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px;">
                                <option value="">-- Todos los Clientes --</option>
                                ${opcionesCliente}
                            </select>
                        </div>
                        <div>
                            <label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Estado del Equipo:</label>
                            <select id="filtro-estado" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px;">
                                <option value="">-- Todos los Estados --</option>
                                <option value="NUEVO" ${f.estado === 'NUEVO' ? 'selected' : ''}>NUEVO</option>
                                <option value="ACTIVO" ${f.estado === 'ACTIVO' ? 'selected' : ''}>ACTIVO</option>
                                <option value="BAJA" ${f.estado === 'BAJA' ? 'selected' : ''}>BAJA</option>
                                <option value="SUSPENDIDO" ${f.estado === 'SUSPENDIDO' ? 'selected' : ''}>SUSPENDIDO</option>
                            </select>
                        </div>
                        <div style="display: flex; gap: 15px;">
                            <div style="flex: 1;">
                                <label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Vencimiento Desde:</label>
                                <input type="date" id="filtro-fecha-inicio" value="${f.fechaInicio}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; color-scheme: dark;">
                            </div>
                            <div style="flex: 1;">
                                <label style="display: block; color: #aaa; font-size: 0.8rem; margin-bottom: 5px;">Vencimiento Hasta:</label>
                                <input type="date" id="filtro-fecha-fin" value="${f.fechaFin}" style="width: 100%; padding: 8px; background: #111; border: 1px solid #444; color: #fff; border-radius: 6px; color-scheme: dark;">
                            </div>
                        </div>
                    </div>
                    
                    <div style="display: flex; justify-content: space-between; gap: 15px; margin-top: 25px;">
                        <button onclick="appSatelitales.limpiarFiltrosAvanzados()" style="flex: 1; padding: 12px; background: #333; color: #fff; border: 1px solid #555; border-radius: 6px; cursor: pointer; font-weight:bold;">Limpiar y Cerrar</button>
                        <button onclick="appSatelitales.aplicarFiltrosAvanzados()" style="flex: 1; padding: 12px; background: #64b5f6; color: #000; border: none; border-radius: 6px; cursor: pointer; font-weight:bold;">Aplicar Filtros</button>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHTML);
    }

    aplicarFiltrosAvanzados() {
        this.filtrosAvanzados = {
            cliente: document.getElementById('filtro-cliente').value,
            estado: document.getElementById('filtro-estado').value,
            fechaInicio: document.getElementById('filtro-fecha-inicio').value,
            fechaFin: document.getElementById('filtro-fecha-fin').value
        };

        this.aplicarFiltrosYRenderizar();
        document.getElementById('modal-filtros-sat').remove();
    }

    limpiarFiltrosAvanzados() {
        this.filtrosAvanzados = {
            cliente: '',
            estado: '',
            fechaInicio: '',
            fechaFin: ''
        };

        this.aplicarFiltrosYRenderizar();
        document.getElementById('modal-filtros-sat').remove();
    }
}

// INICIALIZACIÓN
document.addEventListener('DOMContentLoaded', () => {
    window.appSatelitales = new InventarioSatelital();
});
