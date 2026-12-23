class SoporteTecnico {
    constructor() {
        this.container = document.getElementById('grid-salidas');
        this.sheetId = '1JpRyU-cFuGpmZpfuTil7FicbyFUrX3GS_nMUZLSUKKM';

        this.urls = {
            principal: 'https://script.google.com/macros/s/AKfycbxechSb9x2TtDrI_E8egBEkGjZOOFGMXNl5UiBjB9s8n_hJwH6qGHe5aEMMENaEO39H/exec',
            jasperConsulta: 'https://script.google.com/macros/s/AKfycbxechSb9x2TtDrI_E8egBEkGjZOOFGMXNl5UiBjB9s8n_hJwH6qGHe5aEMMENaEO39H/exec',
            edicionGeneral: 'https://script.google.com/macros/s/AKfycbzgwP6L_DDx5XXidThkm__ECIEX8uba7tbqTlh-JOWACArOkaoRPDIf80qaVsf7gwGz/exec'
        };

        this.equipos = [];
        this.equipoSeleccionado = null;
        this.sensoresStockCache = null;
        this.catalogosEnvioCache = null;
        this.estadosServicioBase = ['STOCK TECNICO', 'INSTALADO', 'DESINSTALADO', 'PERDIDO'];
        this.combosOpciones = {};
        this.Actual = localStorage.getItem('Global') || '';
        this.crearBotonReinicioMasivo();
        this.iniciar();
    }

    escaparHTML(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    esSuperAdmin() {
        const rol = String(window.appLogin?.obtenerUsuarioActual?.()?.rol || '').trim().toUpperCase();
        return rol === 'SUPER_ADMIN';
    }

    obtenerEstadosServicioExtra() {
        try {
            const raw = localStorage.getItem('puk_estados_servicio_extra');
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr.map(v => String(v || '').trim().toUpperCase()).filter(Boolean) : [];
        } catch (e) {
            return [];
        }
    }

    guardarEstadoServicioExtra(nuevoEstado) {
        const limpio = String(nuevoEstado || '').trim().toUpperCase();
        if (!limpio || this.estadosServicioBase.includes(limpio)) return;
        const extras = this.obtenerEstadosServicioExtra();
        if (!extras.includes(limpio)) {
            extras.push(limpio);
            localStorage.setItem('puk_estados_servicio_extra', JSON.stringify(extras));
        }
    }

    // =========================================================================
    // 1. NAVEGACIÓN, CARGA DE INVENTARIO Y BÚSQUEDA GLOBAL
    // =========================================================================
    cambiarVista(vistaDestino) {
        const botones = document.querySelectorAll('.tab-btn');
        botones.forEach(btn => btn.classList.remove('activo'));

        ['vista-soporte', 'vista-monitores', 'vista-diagnostico', 'vista-stock', 'vista-satelitales', 'vista-auditoria'].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.classList.add('vista-oculta');
                el.classList.remove('vista-activa');
            }
        });

        const vistaMostrada = document.getElementById(`vista-${vistaDestino}`);
        if (vistaMostrada) {
            vistaMostrada.classList.remove('vista-oculta');
            vistaMostrada.classList.add('vista-activa');
        }

        // Índices: 0:Stock, 1:Satelitales, 2:Soporte, 3:Monitores, 4:Diagnostico, 5:Auditoria
        const mapaBotones = { stock: 0, satelitales: 1, soporte: 2, monitores: 3, diagnostico: 4, auditoria: 5 };
        const idx = mapaBotones[vistaDestino];
        if (idx !== undefined && botones[idx]) {
            botones[idx].classList.add('activo');
        }
        if (vistaDestino === 'soporte') {
            this.renderizar();
        }
        if (vistaDestino === 'auditoria') {
            if (!window.appAuditoria && typeof SistemaAuditoriaPUK !== 'undefined') {
                window.appAuditoria = new SistemaAuditoriaPUK('vista-auditoria');
            }
            if (window.appAuditoria) {
                window.appAuditoria.cargarEventos();
            }
        }
        const btnMasivo = document.getElementById('btn-reinicio-masivo-flotante');
        if (btnMasivo) {
            btnMasivo.style.display = (vistaDestino === 'soporte') ? 'flex' : 'none';
        }
    }

    async iniciar() {
        if (!this.container) return;
        this.container.innerHTML = '<p style="text-align:center; color: #ffb74d; padding: 20px;">Conectando con el Inventario en la nube...</p>';

        const urlInventario = `https://docs.google.com/spreadsheets/d/${this.sheetId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent('Salidas')}&t=${Date.now()}`;

        try {
            const respuestaInv = await fetch(urlInventario);
            const textInv = await respuestaInv.text();
            const jsonInv = JSON.parse(textInv.substring(47).slice(0, -2));

            const colsHeaders = (jsonInv.table.cols || []).map(c => String(c.label || '').trim().toUpperCase());
            const idxS1 = colsHeaders.indexOf('SENSOR 1') !== -1 ? colsHeaders.indexOf('SENSOR 1') : 16;
            const idxS2 = colsHeaders.indexOf('SENSOR 2') !== -1 ? colsHeaders.indexOf('SENSOR 2') : 17;
            const idxS3 = colsHeaders.indexOf('SENSOR 3') !== -1 ? colsHeaders.indexOf('SENSOR 3') : 18;
            const idxS4 = colsHeaders.indexOf('SENSOR 4') !== -1 ? colsHeaders.indexOf('SENSOR 4') : 19;

            let idxTecnico = colsHeaders.findIndex(h => h.includes('TECNICO') || h.includes('TÉCNICO') || h.includes('TALLER'));
            if (idxTecnico === -1 && jsonInv.table.rows?.[0]?.c) {
                const primeraFila = jsonInv.table.rows[0].c.map(c => String(c?.v || c?.f || '').trim().toUpperCase());
                idxTecnico = primeraFila.findIndex(h => h.includes('TECNICO') || h.includes('TÉCNICO') || h.includes('TALLER'));
            }

            this.equipos = [];
            jsonInv.table.rows.forEach((row, index) => {
                if (row && row.c && index > 0) {
                    const val = (colIndex) => {
                        const c = row.c[colIndex];
                        if (!c) return '';
                        if (c.f !== undefined && c.f !== null) return c.f;
                        return c.v !== undefined && c.v !== null ? c.v : '';
                    };
                    const equipo = {
                        marca: val(1) || 'SIN MARCA',
                        modelo: val(2) || 'SIN MODELO',
                        id: val(3) || 'N/A',
                        imei: val(4) || 'N/A',
                        linea: val(5) || 'SIN NÚMERO',
                        iccid: val(6) || 'N/A',
                        compania: val(7) || 'N/A',
                        estado: val(8) || 'N/A',
                        cliente: val(9) || 'SIN CLIENTE',
                        estadoServicio: val(10) || 'PENDIENTE',
                        unidad: val(11) || 'SIN UNIDAD',
                        marcaModeloUnidad: val(12) || 'pendiente de asignar',
                        anio: val(13) || 'pendiente de asignar',
                        numSerie: val(14) || 'pendiente de asignar',
                        tipoServicio: val(15) || 'PENDIENTE DE ASIGNAR',
                        sensor1: val(idxS1) || '',
                        sensor2: val(idxS2) || '',
                        sensor3: val(idxS3) || '',
                        sensor4: val(idxS4) || '',
                        tecnico: idxTecnico !== -1 ? (val(idxTecnico) || '---') : '---'
                    };
                    const tieneId = equipo.id !== 'N/A' && String(equipo.id).trim() !== '';
                    const tieneImei = equipo.imei !== 'N/A' && String(equipo.imei).trim() !== '';
                    if (tieneId || tieneImei) {
                        this.equipos.push(equipo);
                    }
                }
            });

            const inputBuscador = document.getElementById('buscador-global');
            if (inputBuscador) {
                inputBuscador.value = this.Actual;
                const btnLimpiar = document.getElementById('btn-limpiar-busqueda');
                if (btnLimpiar) {
                    btnLimpiar.style.display = this.Actual ? 'block' : 'none';
                }
            }

            this.renderizar();

            if (this.Actual !== '') {
                setTimeout(() => this.buscarGlobal(this.Actual), 500);
            }
        } catch (error) {
            console.error("Error al conectar con Google Sheets:", error);
            this.container.innerHTML = '<p style="text-align:center; color:#ff4c4c;">Error al cargar inventario.</p>';
        }
    }

    buscarGlobal(texto) {
        this.Actual = texto;
        localStorage.setItem('Global', texto);

        const btnLimpiar = document.getElementById('btn-limpiar-busqueda');
        if (btnLimpiar) {
            btnLimpiar.style.display = texto.length > 0 ? 'block' : 'none';
        }

        this.renderizar();

        if (window.appStock) window.appStock.filtrarTabla(texto);
        if (window.appSatelitales) window.appSatelitales.filtrarTabla(texto);

        const query = texto.toLowerCase().trim();
        const filasMapon = document.querySelectorAll('#mapon-tbody tr');

        filasMapon.forEach(fila => {
            if (query === '') {
                fila.style.display = '';
            } else {
                const contenido = fila.textContent.toLowerCase();
                fila.style.display = contenido.includes(query) ? '' : 'none';
            }
        });
    }

    limpiarBusqueda() {
        const input = document.getElementById('buscador-global');
        if (input) input.value = '';
        this.buscarGlobal('');
    }

    renderizar() {
        if (!this.container) return;
        this.container.innerHTML = '';
        const query = this.Actual.toLowerCase().trim();

        let maponData = [];
        for (let key in window) {
            if (window[key] && window[key].datosUnidades && Array.isArray(window[key].datosUnidades)) {
                maponData = window[key].datosUnidades;
                break;
            }
        }

        if (!Array.isArray(this.equipos)) this.equipos = [];

        const equiposFiltrados = this.equipos.filter(eq => {
            if (query === '') return true;
            return Object.values(eq).some(valor => String(valor).toLowerCase().includes(query));
        });

        if (equiposFiltrados.length === 0) {
            this.container.innerHTML = '<p style="color:#a0a0a0; text-align:center;">Sin resultados.</p>';
            return;
        }

        const limpiarClave = (v) => String(v || '').replace(/\.0$/, '').replace(/\s+/g, '').trim().toLowerCase();

        equiposFiltrados.forEach(eq => {
            const tarjeta = document.createElement('div');
            tarjeta.className = 'tarjeta-gps';

            let estadoServicioFinal = eq.estadoServicio;
            let unidadFinal = eq.unidad;
            let marcaModeloUnidadFinal = eq.marcaModeloUnidad;
            let anioFinal = eq.anio;
            let numSerieFinal = eq.numSerie;
            let clienteFinal = eq.cliente;

            if (maponData.length > 0) {
                const idSoporte = limpiarClave(eq.id);
                const imeiSoporte = limpiarClave(eq.imei);

                const eqMapon = maponData.find(m => {
                    const rawMapon = m['Núm. de serie '] || m['Núm. de serie'] || m['ID disp.'] || m['IMEI'] || '';
                    const idM = limpiarClave(rawMapon);
                    return (idM !== '' && idM !== 's/n') && (idM === idSoporte || idM === imeiSoporte);
                });

                if (eqMapon) {
                    estadoServicioFinal = 'INSTALADO';
                    unidadFinal = eqMapon['Economico'] || eqMapon['Name'] || eq.unidad;
                    const mMarca = eqMapon['Marca'] || eqMapon['Vehicle brand'] || '';
                    const mModelo = eqMapon['Modelo'] || eqMapon['Vehicle model'] || '';
                    marcaModeloUnidadFinal = `${mMarca} ${mModelo}`.trim() || eq.marcaModeloUnidad;
                    anioFinal = eqMapon['Año fabricación'] || eqMapon['Año'] || eqMapon['Year'] || eq.anio;
                    numSerieFinal = eqMapon['VIN'] || eqMapon['Chassis number'] || eq.numSerie;
                    clienteFinal = eqMapon['Compañía:'] || eqMapon['Compañía'] || eqMapon['Company'] || eq.cliente;
                } else {
                    estadoServicioFinal = 'PENDIENTE';
                }
            }

            eq.estadoServicioVisible = estadoServicioFinal;
            eq.unidadVisible = unidadFinal;
            eq.clienteVisible = clienteFinal;
            eq.marcaModeloUnidadVisible = marcaModeloUnidadFinal;
            eq.anioVisible = anioFinal;
            eq.numSerieVisible = numSerieFinal;

            tarjeta.innerHTML = `
                <div class="tarjeta-unidad">${eq.unidadVisible}</div>
                <div class="tarjeta-cliente">${eq.clienteVisible} (${eq.id})</div>
                <h2 class="tarjeta-marca">${eq.marca}</h2>
                <div class="tarjeta-modelo">${eq.modelo}</div>
                <div class="tarjeta-servicio">${eq.estadoServicioVisible}</div>
            `;
            tarjeta.onclick = () => this.abrirDetalles(eq);
            this.container.appendChild(tarjeta);
        });
    }

    // =========================================================================
    // 2. PANEL DE DETALLES, SENSORES FyT, TÉCNICO/TALLER Y EDICIÓN GENERAL
    // =========================================================================
    abrirDetalles(eq) {
        document.body.classList.add('con-panel-abierto');
        document.getElementById('panel-detalles').classList.add('abierto');
        this.equipoSeleccionado = eq;

        document.getElementById('det-titulo-contenedor').innerHTML = `
            <h1 class="titulo-detalles" id="det-titulo">${eq.unidadVisible || eq.unidad}</h1>
            <div style="display: inline-flex; align-items: center; gap: 6px; margin-left: 4px;">
                <span class="icono-editar" onclick="appSoporte.activarEdicionGeneral()" title="Editar equipo" style="margin: 0;">✏️</span>
                <span class="icono-editar" onclick="appSoporte.eliminarEquipoDefinitivo()" title="Eliminar equipo definitivamente" style="margin: 0; border-color: rgba(255, 82, 82, 0.45); color: #ff5252;">🗑️</span>
                <span class="icono-editar" onclick="appSoporte.devolverAStock()" title="Devolver a Stock" style="margin: 0; border-color: rgba(251, 192, 45, 0.5); color: #fbc02d;">📦</span>
            </div>
        `;
        document.getElementById('det-id').innerText = eq.id;
        document.getElementById('det-linea').innerText = eq.linea;
        document.getElementById('det-iccid').innerText = eq.iccid;
        document.getElementById('det-imei').innerText = eq.imei;
        document.getElementById('det-marca').innerText = eq.marca;
        document.getElementById('det-modelo').innerText = eq.modelo;
        document.getElementById('det-cliente').innerText = eq.clienteVisible || eq.cliente;
        document.getElementById('det-tipo-servicio').innerText = eq.tipoServicio;
        document.getElementById('det-servicio').innerText = eq.estadoServicioVisible || eq.estadoServicio;
        const elTec = document.getElementById('det-tecnico');
        if (elTec) elTec.innerText = eq.tecnico || '---';
        document.getElementById('det-marcaModeloUnidad').innerText = eq.marcaModeloUnidadVisible || eq.marcaModeloUnidad;
        document.getElementById('det-anio').innerText = eq.anioVisible || eq.anio;
        document.getElementById('det-numSerie').innerText = eq.numSerieVisible || eq.numSerie;

        const mostrarSensores = this.requiereSensores(eq.tipoServicio);
        [1, 2, 3, 4].forEach(n => {
            const fila = document.getElementById(`fila-det-sensor-${n}`);
            const celda = document.getElementById(`det-sensor${n}`);
            if (fila) fila.style.display = mostrarSensores ? '' : 'none';
            if (celda) celda.innerText = eq[`sensor${n}`] || '---';
        });

        const estadoActualVis = String(eq.estadoServicioVisible || eq.estadoServicio || '').trim().toUpperCase();
        const tieneSensores = Boolean(eq.sensor1 || eq.sensor2 || eq.sensor3 || eq.sensor4);
        if (estadoActualVis === 'INSTALADO' && tieneSensores) {
            this.sincronizarSensoresInstalado(eq);
        }
        if (estadoActualVis === 'INSTALADO' && String(eq.estadoServicio || '').trim().toUpperCase() !== 'INSTALADO') {
            this.notificarInstalacionCompletada(eq);
        }

        // Botones dinámicos de plataforma (SCUTI / FOTA / DMP)
        const modeloUpper = `${eq.marca || ''} ${eq.modelo || ''}`.toUpperCase();
        let plataforma = null;

        if (modeloUpper.includes('SUNTECH') || /ST\s*-?\s*\d/.test(modeloUpper)) {
            plataforma = {
                nombreWeb: 'SCUTI WEB',
                nombreCmd: 'COMANDO SCUTI',
                url: 'https://www.suntechscuti.com/scuti/Login',
                color: '#ffb74d'
            };
        } else if (modeloUpper.includes('TELTONIKA') || modeloUpper.includes('FMC') || modeloUpper.includes('FMB')) {
            plataforma = {
                nombreWeb: 'FOTA WEB',
                nombreCmd: 'COMANDO FOTA',
                url: 'https://fota.teltonika.lt/devices?root=27623',
                color: '#ffb74d'
            };
        } else if (modeloUpper.includes('RUPTELA') || modeloUpper.includes('HCV') || modeloUpper.includes('PRO') || modeloUpper.includes('TRACE5')) {
            plataforma = {
                nombreWeb: 'DMP WEB',
                nombreCmd: 'COMANDO DMP',
                url: 'https://dmp.ruptela.com/login',
                color: '#ffb74d'
            };
        }

        const cajaBotonesRedondos = document.querySelector('.panel-botones');
        if (cajaBotonesRedondos) {
            const btnWebOld = document.getElementById('btn-dinamico-web');
            const btnComandoOld = document.getElementById('btn-dinamico-comando');
            if (btnWebOld) btnWebOld.remove();
            if (btnComandoOld) btnComandoOld.remove();

            if (plataforma) {
                const btnWeb = document.createElement('button');
                btnWeb.id = 'btn-dinamico-web';
                btnWeb.className = 'btn-accion';
                btnWeb.onclick = () => window.open(plataforma.url, '_blank');
                btnWeb.innerHTML = `
                    <div class="icono" style="background-color: ${plataforma.color}; color: #111;">T</div>
                    ${plataforma.nombreWeb}
                `;

                const btnComando = document.createElement('button');
                btnComando.id = 'btn-dinamico-comando';
                btnComando.className = 'btn-accion';
                btnComando.onclick = () => appSoporte.enviarSMS('comando_plataforma', eq.id);
                btnComando.innerHTML = `
                    <div class="icono" style="background-color: ${plataforma.color}; color: #111;">🗔</div>
                    ${plataforma.nombreCmd}
                `;

                cajaBotonesRedondos.appendChild(btnWeb);
                cajaBotonesRedondos.appendChild(btnComando);
            }
        }

        // Botón siempre visible de Telcel Jasper
        const contenedorAsistenteBody = document.querySelector('.comandos-body');
        const botonJasperExistente = document.getElementById('contenedor-jasper-panel');

        if (!botonJasperExistente && contenedorAsistenteBody) {
            const wrapperJasper = document.createElement('div');
            wrapperJasper.id = 'contenedor-jasper-panel';
            wrapperJasper.style.cssText = "margin-top: 15px; border-top: 1px dashed #444; padding-top: 15px; text-align: center;";
            wrapperJasper.innerHTML = `
                <button onclick="appSoporte.consultarJasperLinea('${eq.iccid}')" style="background: #00c853; color: white; border: none; padding: 8px 15px; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 11px; width: 100%;">
                    📡 Consultar Estado en Telcel Jasper
                </button>
                <div id="jasper-resultado-box" style="margin-top: 10px;"></div>
            `;
            contenedorAsistenteBody.appendChild(wrapperJasper);
        } else if (botonJasperExistente) {
            const btnJasper = botonJasperExistente.querySelector('button');
            if (btnJasper) btnJasper.setAttribute('onclick', `appSoporte.consultarJasperLinea('${eq.iccid}')`);
            const boxJasper = document.getElementById('jasper-resultado-box');
            if (boxJasper) boxJasper.innerHTML = '';
        }

        this.iniciarAsistente();
    }

    cerrarDetalles() {
        document.body.classList.remove('con-panel-abierto');
        document.getElementById('panel-detalles').classList.remove('abierto');
    }

    requiereSensores(tipoServicio) {
        const norm = String(tipoServicio || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toUpperCase()
            .trim();
        return norm.includes('COMBUSTIBLE') || norm.includes('TEMPERATURA');
    }

    async sincronizarSensoresInstalado(eq) {
        if (!eq || !eq.imei || eq.imei === 'N/A') return;
        try {
            await fetch(this.urls.principal, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: 'sincronizar_estado_sensores',
                    imeiEquipo: eq.imei,
                    cliente: eq.clienteVisible || eq.cliente,
                    estadoServicio: 'INSTALADO'
                })
            });
        } catch (e) {
            console.warn('No se pudo sincronizar estado de sensores:', e);
        }
    }

    async notificarInstalacionCompletada(eq) {
        if (!eq) return;
        const usuario = window.appLogin?.obtenerUsuarioActual?.() || {};
        try {
            const resp = await fetch(this.urls.principal, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: 'marcar_instalacion_completada',
                    idEquipo: eq.id,
                    imeiEquipo: eq.imei,
                    unidad: eq.unidadVisible || eq.unidad,
                    usuarioCorreo: usuario.correo || '',
                    usuarioNombre: usuario.nombre || ''
                })
            });
            const data = await resp.json();
            eq.estadoServicio = 'INSTALADO';
            if (data && data.actualizado) {
                eq.tecnico = 'INSTALACION COMPLETADA';
            }
        } catch (e) {
            console.warn('No se pudo actualizar INSTALACION COMPLETADA:', e);
        }
    }

    async cargarCatalogosEnvio(forzar = false) {
        if (this.catalogosEnvioCache && !forzar) return this.catalogosEnvioCache;
        try {
            const resp = await fetch(this.urls.principal, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ accion: 'obtener_catalogos_envio' })
            });
            const data = await resp.json();
            if (data && data.success && Array.isArray(data.tecnicos)) {
                this.catalogosEnvioCache = data.tecnicos;
                return data.tecnicos;
            }
        } catch (e) {
            console.warn('No se pudo cargar catálogo de técnicos:', e);
        }

        // Respaldo local con los técnicos ya registrados en Salidas
        const nombresLocal = this.obtenerOpcionesColumna('tecnico')
            .filter(n => n !== '---' && n.toUpperCase() !== 'INSTALACION COMPLETADA');
        this.catalogosEnvioCache = nombresLocal.map(nombre => ({ nombre, plaza: '', telefono: '' }));
        return this.catalogosEnvioCache;
    }

    obtenerOpcionesColumna(campo, campoVisible = null, extrasBase = []) {
        const ignorar = new Set(['', 'N/A', 'S/N', 'SIN MARCA', 'SIN MODELO', 'SIN CLIENTE', 'PENDIENTE DE ASIGNAR']);
        const mapaUnicos = new Map();

        const agregar = (val) => {
            const limpio = String(val || '').trim();
            const clave = limpio.toUpperCase();
            if (!ignorar.has(clave) && !mapaUnicos.has(clave)) {
                mapaUnicos.set(clave, limpio);
            }
        };

        extrasBase.forEach(agregar);
        (this.equipos || []).forEach(eq => {
            agregar(eq[campo]);
            if (campoVisible) agregar(eq[campoVisible]);
        });

        return Array.from(mapaUnicos.values()).sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
    }

    mostrarOpcionesCombo(idInput, filtrar = false) {
        const input = document.getElementById(idInput);
        const lista = document.getElementById(`drop-${idInput}`);
        if (!input || !lista) return;

        const opciones = (this.combosOpciones && this.combosOpciones[idInput]) || [];
        const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        const query = norm(input.value);

        let resultados = opciones;
        if (filtrar && query !== '') {
            resultados = opciones
                .filter(op => norm(op).includes(query))
                .sort((a, b) => {
                    const aStart = norm(a).startsWith(query) ? 0 : 1;
                    const bStart = norm(b).startsWith(query) ? 0 : 1;
                    return aStart - bStart || a.localeCompare(b, 'es', { sensitivity: 'base' });
                });
        }

        if (resultados.length === 0) {
            if (query !== '') {
                lista.innerHTML = `<div style="padding: 8px 10px; color: #888; font-size: 0.78rem; font-style: italic;">✨ "${this.escaparHTML(input.value.trim())}" se guardará como valor nuevo</div>`;
                lista.style.display = 'block';
            } else {
                lista.style.display = 'none';
            }
            return;
        }

        const valActualNorm = norm(input.value);
        lista.innerHTML = resultados.map(op => {
            const esActual = valActualNorm && norm(op) === valActualNorm;
            const opEnc = encodeURIComponent(op).replace(/'/g, '%27');
            return `
                <div onmousedown="event.preventDefault(); appSoporte.seleccionarOpcionCombo('${idInput}', '${opEnc}')"
                    onmouseover="this.style.background='#2a2a2a'; this.style.color='#ffb74d';"
                    onmouseout="this.style.background='${esActual ? 'rgba(255,183,77,0.12)' : 'transparent'}'; this.style.color='${esActual ? '#ffb74d' : '#eee'}';"
                    style="padding: 7px 10px; cursor: pointer; font-size: 0.85rem; border-bottom: 1px solid #222; background: ${esActual ? 'rgba(255,183,77,0.12)' : 'transparent'}; color: ${esActual ? '#ffb74d' : '#eee'};">
                    ${this.escaparHTML(op)}
                </div>
            `;
        }).join('');

        lista.style.display = 'block';
    }

    seleccionarOpcionCombo(idInput, valorCodificado) {
        const input = document.getElementById(idInput);
        const valor = decodeURIComponent(valorCodificado);
        if (input) input.value = valor;
        this.ocultarOpcionesCombo(idInput);

        if (idInput === 'input-edit-tipoServicio') {
            this.actualizarVisibilidadSensoresEdicion(valor);
        }
    }

    ocultarOpcionesCombo(idInput) {
        const lista = document.getElementById(`drop-${idInput}`);
        if (lista) lista.style.display = 'none';
    }

    manejarCambioEstadoServicio(selectEl) {
        const inputNuevo = document.getElementById('input-edit-estadoServicio-nuevo');
        if (!inputNuevo) return;
        const mostrar = selectEl && selectEl.value === '__NUEVO_ESTADO__';
        inputNuevo.style.display = mostrar ? 'block' : 'none';
        if (mostrar) inputNuevo.focus();
        else inputNuevo.value = '';
    }

    manejarCambioTecnico(selectEl) {
        const boxNuevo = document.getElementById('box-nuevo-tecnico-soporte');
        const esNuevo = selectEl && selectEl.value === '__NUEVO_TECNICO__';
        if (boxNuevo) {
            boxNuevo.style.display = esNuevo ? 'flex' : 'none';
            if (esNuevo) {
                const inpNom = document.getElementById('input-nuevo-tec-nombre');
                if (inpNom && !inpNom.value) inpNom.focus();
            }
        }

        // Si se asigna un técnico y el estado venía en formato viejo "STOCK TECNICO - Nombre", normalizarlo
        if (selectEl && selectEl.value !== '') {
            const selEstado = document.getElementById('input-edit-estadoServicio');
            if (selEstado && /^STOCK\s+T[ÉE]CNICO\s*[-–]/i.test(selEstado.value)) {
                selEstado.value = 'STOCK TECNICO';
                this.manejarCambioEstadoServicio(selEstado);
            }
        }
    }

    aplicarTecnicoSugerido(nombreCodificado) {
        const nombreSug = decodeURIComponent(nombreCodificado);
        const sel = document.getElementById('input-edit-tecnico');
        if (!sel) return;

        const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        const sugNorm = norm(nombreSug);

        const opcionesReales = Array.from(sel.options).filter(o => o.value && o.value !== '__NUEVO_TECNICO__');
        const match = opcionesReales.find(o => {
            const valN = norm(o.value);
            return valN === sugNorm || (valN.length >= 4 && sugNorm.includes(valN));
        });

        if (match) {
            sel.value = match.value;
            this.manejarCambioTecnico(sel);
        } else {
            sel.value = '__NUEVO_TECNICO__';
            this.manejarCambioTecnico(sel);
            const inpNom = document.getElementById('input-nuevo-tec-nombre');
            if (inpNom) inpNom.value = nombreSug;
        }
    }

    async renderizarSelectorTecnicoEdicion(eq) {
        const elDetTec = document.getElementById('det-tecnico');
        if (!elDetTec) return;

        elDetTec.innerHTML = `<select id="input-edit-tecnico" class="input-edicion-general" style="background:#111; color:#fff;"><option value="">⏳ Cargando técnicos...</option></select>`;

        const tecnicos = await this.cargarCatalogosEnvio();
        if (this.equipoSeleccionado !== eq) return;

        const tecActual = (String(eq.tecnico || '').trim() === '---') ? '' : String(eq.tecnico || '').trim();
        const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

        const opciones = ['<option value="">-- Sin asignar --</option>'];
        let existeActual = false;

        tecnicos.forEach(t => {
            const nombre = String(t.nombre || '').trim();
            if (!nombre) return;
            const esActual = tecActual && norm(tecActual) === norm(nombre);
            if (esActual) existeActual = true;
            const etiqueta = t.plaza ? `${nombre} (${t.plaza})` : nombre;
            opciones.push(`<option value="${this.escaparHTML(nombre)}" ${esActual ? 'selected' : ''}>${this.escaparHTML(etiqueta)}</option>`);
        });

        if (tecActual && !existeActual) {
            opciones.push(`<option value="${this.escaparHTML(tecActual)}" selected>${this.escaparHTML(tecActual)} (Actual)</option>`);
        }

        opciones.push('<option value="__NUEVO_TECNICO__">➕ Registrar nuevo técnico / taller...</option>');

        const matchTecEstado = String(eq.estadoServicio || '').match(/^STOCK\s+T[ÉE]CNICO\s*[-–]\s*(.+)$/i);
        const tecSugerido = (!tecActual && matchTecEstado) ? matchTecEstado[1].trim() : '';
        const tecSugEnc = tecSugerido ? encodeURIComponent(tecSugerido).replace(/'/g, '%27') : '';

        const hintHTML = tecSugerido ? `
            <div style="margin-top: 5px; font-size: 0.75rem; color: #ffb74d; display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                <span>💡 Detectado en Estado: <b>${this.escaparHTML(tecSugerido)}</b></span>
                <button type="button" onclick="appSoporte.aplicarTecnicoSugerido('${tecSugEnc}')"
                    style="background: rgba(255,183,77,0.16); color: #ffb74d; border: 1px solid #ffb74d; border-radius: 4px; padding: 1px 7px; font-size: 0.72rem; cursor: pointer; font-weight: bold;">
                    Usar
                </button>
            </div>
        ` : '';

        elDetTec.innerHTML = `
            <div style="width: 100%;">
                <select id="input-edit-tecnico" class="input-edicion-general" style="background:#111; color:#fff;"
                    onchange="appSoporte.manejarCambioTecnico(this)">
                    ${opciones.join('')}
                </select>
                ${hintHTML}
                <div id="box-nuevo-tecnico-soporte" style="display: none; flex-direction: column; gap: 6px; margin-top: 8px; padding: 8px; background: #161616; border: 1px dashed #ffb74d; border-radius: 6px;">
                    <input type="text" id="input-nuevo-tec-nombre" class="input-edicion-general" placeholder="Nombre del taller o técnico">
                    <input type="text" id="input-nuevo-tec-plaza" class="input-edicion-general" placeholder="Plaza / Ciudad">
                    <input type="text" id="input-nuevo-tec-telefono" class="input-edicion-general" placeholder="Teléfono">
                </div>
            </div>
        `;
    }

    async activarEdicionGeneral() {
        const eq = this.equipoSeleccionado;
        this.combosOpciones = {};

        document.getElementById('det-titulo-contenedor').innerHTML = `
            <input type="text" id="input-edit-unidad" value="${this.escaparHTML(eq.unidad || '')}" class="input-edicion-general" style="font-size: 1.5rem; width: 50%;">
            <button class="btn-guardar-edicion" onclick="appSoporte.guardarEdicionGeneral()">Guardar</button>
            <button class="btn-cancelar" onclick="appSoporte.abrirDetalles(appSoporte.equipoSeleccionado)" style="padding: 5px;">✖</button>
        `;

        const crearInput = (idHTML, idInput, valor, extraAttr = '') => {
            const valSeguro = this.escaparHTML(valor || '');
            document.getElementById(idHTML).innerHTML = `<input type="text" id="${idInput}" value="${valSeguro}" class="input-edicion-general" ${extraAttr}>`;
        };

        const crearComboEditable = (idHTML, idInput, valor, opciones, onInputExtra = '') => {
            this.combosOpciones[idInput] = opciones;
            const valSeguro = this.escaparHTML(valor || '');
            const eventoInput = `appSoporte.mostrarOpcionesCombo('${idInput}', true); ${onInputExtra}`;

            document.getElementById(idHTML).innerHTML = `
                <div style="position: relative; width: 100%;">
                    <input type="text" id="${idInput}" value="${valSeguro}" class="input-edicion-general" autocomplete="off"
                        onfocus="appSoporte.mostrarOpcionesCombo('${idInput}', false)"
                        onclick="appSoporte.mostrarOpcionesCombo('${idInput}', false)"
                        oninput="${eventoInput}"
                        onblur="appSoporte.ocultarOpcionesCombo('${idInput}')">
                    <div id="drop-${idInput}" style="display: none; position: absolute; left: 0; right: 0; top: calc(100% + 2px); max-height: 190px; overflow-y: auto; background: #161616; border: 1px solid #ffb74d; border-radius: 6px; z-index: 9999; box-shadow: 0 8px 20px rgba(0,0,0,0.75); text-align: left;"></div>
                </div>
            `;
        };

        const opMarcas = this.obtenerOpcionesColumna('marca');
        const opModelos = this.obtenerOpcionesColumna('modelo');
        const opClientes = this.obtenerOpcionesColumna('cliente', 'clienteVisible');
        const opTiposServicio = this.obtenerOpcionesColumna('tipoServicio');

        crearInput('det-linea', 'input-edit-linea', eq.linea);
        crearInput('det-iccid', 'input-edit-iccid', eq.iccid);
        crearInput('det-imei', 'input-edit-imei', eq.imei);

        crearComboEditable('det-marca', 'input-edit-marca', eq.marca, opMarcas);
        crearComboEditable('det-modelo', 'input-edit-modelo', eq.modelo, opModelos);
        crearComboEditable('det-cliente', 'input-edit-cliente', eq.clienteVisible || eq.cliente, opClientes);
        crearComboEditable('det-tipo-servicio', 'input-edit-tipoServicio', eq.tipoServicio, opTiposServicio, 'appSoporte.actualizarVisibilidadSensoresEdicion(this.value);');

        // ESTADO DEL SERVICIO restringido a 4 opciones (solo SUPER_ADMIN puede agregar nuevas)
        const estadoReal = String(eq.estadoServicio || '').trim();
        const estadoRealUp = estadoReal.toUpperCase();
        const esSA = this.esSuperAdmin();
        const opcionesEstado = [...this.estadosServicioBase];

        if (esSA) {
            this.obtenerEstadosServicioExtra().forEach(ext => {
                if (!opcionesEstado.includes(ext)) opcionesEstado.push(ext);
            });
        }

        const opcionesEstadoHTML = [];
        if (!estadoReal) {
            opcionesEstadoHTML.push('<option value="" selected>-- Seleccionar estado --</option>');
        }

        let encontroActual = false;
        opcionesEstado.forEach(op => {
            const sel = (estadoRealUp && estadoRealUp === op.toUpperCase()) ? 'selected' : '';
            if (sel) encontroActual = true;
            opcionesEstadoHTML.push(`<option value="${this.escaparHTML(op)}" ${sel}>${this.escaparHTML(op)}</option>`);
        });

        if (estadoReal && !encontroActual) {
            const etqActual = esSA ? `${estadoReal} (Actual)` : `${estadoReal} (Actual — no editable)`;
            opcionesEstadoHTML.unshift(`<option value="${this.escaparHTML(estadoReal)}" selected>${this.escaparHTML(etqActual)}</option>`);
        }

        if (esSA) {
            opcionesEstadoHTML.push('<option value="__NUEVO_ESTADO__">➕ Agregar nueva opción...</option>');
        }

        document.getElementById('det-servicio').innerHTML = `
            <div style="width: 100%;">
                <select id="input-edit-estadoServicio" class="input-edicion-general" style="background:#111; color:#fff;"
                    onchange="appSoporte.manejarCambioEstadoServicio(this)">
                    ${opcionesEstadoHTML.join('')}
                </select>
                ${esSA ? `<input type="text" id="input-edit-estadoServicio-nuevo" class="input-edicion-general" placeholder="Nuevo estado (ej. GARANTIA)" style="display:none; margin-top:6px;">` : ''}
            </div>
        `;

        crearInput('det-marcaModeloUnidad', 'input-edit-marcaModeloUnidad', eq.marcaModeloUnidad);
        crearInput('det-anio', 'input-edit-anio', eq.anio);
        crearInput('det-numSerie', 'input-edit-numSerie', eq.numSerie);

        this.sensoresStockCache = null;
        await Promise.all([
            this.renderizarSelectorTecnicoEdicion(eq),
            this.actualizarVisibilidadSensoresEdicion(eq.tipoServicio)
        ]);
    }

    async actualizarVisibilidadSensoresEdicion(tipoServicioVal) {
        const mostrar = this.requiereSensores(tipoServicioVal);
        [1, 2, 3, 4].forEach(n => {
            const fila = document.getElementById(`fila-det-sensor-${n}`);
            if (fila) fila.style.display = mostrar ? '' : 'none';
        });

        if (!mostrar) return;

        if (!this.sensoresStockCache) {
            [1, 2, 3, 4].forEach(n => {
                const celda = document.getElementById(`det-sensor${n}`);
                if (celda) celda.innerHTML = `<select id="input-edit-sensor${n}" class="input-edicion-general"><option value="">⏳ Cargando sensores en stock...</option></select>`;
            });

            try {
                const resp = await fetch(this.urls.principal, {
                    method: 'POST',
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify({
                        accion: 'obtener_sensores_stock',
                        imeiEquipo: this.equipoSeleccionado?.imei || ''
                    })
                });
                const data = await resp.json();
                this.sensoresStockCache = (data.success && Array.isArray(data.sensores)) ? data.sensores : [];
            } catch (e) {
                this.sensoresStockCache = [];
            }
        }

        const eq = this.equipoSeleccionado;
        [1, 2, 3, 4].forEach(n => {
            const celda = document.getElementById(`det-sensor${n}`);
            if (!celda) return;
            const valorActual = String(eq[`sensor${n}`] || '').trim();
            const opciones = ['<option value="">-- Sin asignar --</option>'];

            let existeActualEnLista = false;
            this.sensoresStockCache.forEach(s => {
                const sel = (valorActual && s.valor === valorActual) ? 'selected' : '';
                if (sel) existeActualEnLista = true;
                opciones.push(`<option value="${this.escaparHTML(s.valor)}" ${sel}>${this.escaparHTML(s.etiqueta)}</option>`);
            });

            if (valorActual && !existeActualEnLista) {
                opciones.push(`<option value="${this.escaparHTML(valorActual)}" selected>${this.escaparHTML(valorActual)} (Asignado actual)</option>`);
            }

            celda.innerHTML = `<select id="input-edit-sensor${n}" class="input-edicion-general" style="background:#111; color:#fff;">${opciones.join('')}</select>`;
        });
    }

    async guardarEdicionGeneral() {
        const btn = document.querySelector('.btn-guardar-edicion');
        btn.innerText = "Guardando...";
        btn.disabled = true;

        const eq = this.equipoSeleccionado;
        const esSA = this.esSuperAdmin();
        const estadoAnteriorRaw = String(eq.estadoServicio || '').trim();
        const estadoAnteriorUp = estadoAnteriorRaw.toUpperCase();
        const tecActual = (String(eq.tecnico || '').trim() === '---') ? '' : String(eq.tecnico || '').trim();

        // 1. Validar Estado del Servicio
        const selEstado = document.getElementById('input-edit-estadoServicio');
        let estadoFinal = selEstado ? String(selEstado.value || '').trim() : estadoAnteriorRaw;

        if (estadoFinal === '__NUEVO_ESTADO__') {
            if (!esSA) {
                alert('⚠️ Solo el Admin Supremo puede agregar nuevas opciones en Estado del Servicio.');
                btn.innerText = "Guardar";
                btn.disabled = false;
                return;
            }
            const nuevoEstadoInput = String(document.getElementById('input-edit-estadoServicio-nuevo')?.value || '').trim().toUpperCase();
            if (!nuevoEstadoInput) {
                alert('⚠️ Escribe el nombre del nuevo Estado del Servicio.');
                btn.innerText = "Guardar";
                btn.disabled = false;
                return;
            }
            this.guardarEstadoServicioExtra(nuevoEstadoInput);
            estadoFinal = nuevoEstadoInput;
        } else {
            const estadoFinalUp = estadoFinal.toUpperCase();
            if (!estadoFinal) {
                alert('⚠️ Selecciona un Estado del Servicio.');
                btn.innerText = "Guardar";
                btn.disabled = false;
                return;
            }
            if (!esSA) {
                const permitidos = new Set([...this.estadosServicioBase, estadoAnteriorUp].filter(Boolean));
                if (!permitidos.has(estadoFinalUp)) {
                    alert('⚠️ Solo puedes elegir: STOCK TECNICO, INSTALADO, DESINSTALADO o PERDIDO.');
                    btn.innerText = "Guardar";
                    btn.disabled = false;
                    return;
                }
            }
            if (this.estadosServicioBase.includes(estadoFinalUp)) {
                estadoFinal = estadoFinalUp;
            }
        }

        // 2. Validar Técnico / Taller
        const elTecSel = document.getElementById('input-edit-tecnico');
        const tecValRaw = elTecSel ? String(elTecSel.value || '').trim() : tecActual;
        const esTecnicoNuevo = tecValRaw === '__NUEVO_TECNICO__';
        let tecNuevo = '';
        let plazaNuevoTec = '';
        let telNuevoTec = '';

        if (esTecnicoNuevo) {
            tecNuevo = String(document.getElementById('input-nuevo-tec-nombre')?.value || '').trim();
            plazaNuevoTec = String(document.getElementById('input-nuevo-tec-plaza')?.value || '').trim();
            telNuevoTec = String(document.getElementById('input-nuevo-tec-telefono')?.value || '').trim();

            if (!tecNuevo || !plazaNuevoTec || !telNuevoTec) {
                alert('⚠️ Para registrar un técnico o taller nuevo debes llenar Nombre, Plaza/Ciudad y Teléfono.');
                btn.innerText = "Guardar";
                btn.disabled = false;
                return;
            }
        } else {
            tecNuevo = tecValRaw;
        }

        const cambioTecnico = elTecSel ? (tecNuevo !== tecActual) : false;

        const updates = {
            unidad: document.getElementById('input-edit-unidad').value,
            linea: document.getElementById('input-edit-linea').value,
            iccid: document.getElementById('input-edit-iccid').value,
            imei: document.getElementById('input-edit-imei').value,
            marca: document.getElementById('input-edit-marca').value,
            modelo: document.getElementById('input-edit-modelo').value,
            cliente: document.getElementById('input-edit-cliente').value,
            tipoServicio: document.getElementById('input-edit-tipoServicio').value,
            estadoServicio: estadoFinal,
            marcaModeloUnidad: document.getElementById('input-edit-marcaModeloUnidad').value,
            anio: document.getElementById('input-edit-anio').value,
            numSerie: document.getElementById('input-edit-numSerie').value
        };

        const usaSensores = this.requiereSensores(updates.tipoServicio);
        const sensoresNuevos = usaSensores
            ? [1, 2, 3, 4].map(n => {
                const el = document.getElementById(`input-edit-sensor${n}`);
                return el ? el.value.trim() : (eq[`sensor${n}`] || '');
            })
            : [1, 2, 3, 4].map(n => eq[`sensor${n}`] || '');

        const noVacios = sensoresNuevos.filter(Boolean);
        if (new Set(noVacios).size !== noVacios.length) {
            alert('⚠️ Seleccionaste el mismo sensor más de una vez. Elige sensores distintos.');
            btn.innerText = "Guardar";
            btn.disabled = false;
            return;
        }

        const usuarioActual = window.appLogin?.obtenerUsuarioActual?.() || {};

        try {
            const respuesta = await fetch(this.urls.edicionGeneral, {
                method: 'POST',
                body: JSON.stringify({ id: eq.id, updates: updates })
            });
            const resultado = await respuesta.json();

            if (!resultado.success) {
                throw new Error("No se encontró el ID en Sheets");
            }

            const teniaSensores = Boolean(eq.sensor1 || eq.sensor2 || eq.sensor3 || eq.sensor4);
            if (usaSensores || teniaSensores) {
                const estadoSensorFinal = (updates.estadoServicio || eq.estadoServicioVisible || '').trim();
                const respSens = await fetch(this.urls.principal, {
                    method: 'POST',
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify({
                        accion: 'vincular_sensores_salida',
                        idEquipo: eq.id,
                        imeiEquipo: updates.imei || eq.imei,
                        cliente: updates.cliente || eq.clienteVisible || eq.cliente,
                        estadoServicio: estadoSensorFinal,
                        sensores: sensoresNuevos
                    })
                });
                const resSens = await respSens.json();
                if (!resSens.success) {
                    alert('⚠️ Se guardó la ficha, pero hubo un error al vincular sensores: ' + resSens.error);
                } else {
                    eq.sensor1 = sensoresNuevos[0];
                    eq.sensor2 = sensoresNuevos[1];
                    eq.sensor3 = sensoresNuevos[2];
                    eq.sensor4 = sensoresNuevos[3];
                }
            }

            // 3. Guardar Técnico / Taller y recalcular Resumen Envios
            if (cambioTecnico || esTecnicoNuevo) {
                const respTec = await fetch(this.urls.principal, {
                    method: 'POST',
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify({
                        accion: 'asignar_tecnico_salida',
                        idEquipo: eq.id,
                        imeiEquipo: updates.imei || eq.imei,
                        unidad: updates.unidad || eq.unidadVisible || eq.unidad,
                        tecnico: tecNuevo,
                        esTecnicoNuevo: esTecnicoNuevo,
                        plaza: plazaNuevoTec,
                        telefono: telNuevoTec,
                        permitirLimpiar: true,
                        limpiarEstadoServicio: true,
                        usuarioCorreo: usuarioActual.correo || '',
                        usuarioNombre: usuarioActual.nombre || ''
                    })
                });
                const resTec = await respTec.json();
                if (!resTec.success) {
                    alert('⚠️ Se guardó la ficha, pero no se pudo asignar el técnico: ' + resTec.error);
                } else {
                    eq.tecnico = resTec.tecnico || '---';
                    if (esTecnicoNuevo) this.catalogosEnvioCache = null;
                    if (resTec.estadoServicio) {
                        updates.estadoServicio = resTec.estadoServicio;
                    }
                }
            }

            Object.assign(eq, updates);
            eq.estadoServicioVisible = updates.estadoServicio;

            const estadoNuevoUp = String(updates.estadoServicio || '').trim().toUpperCase();
            if (estadoNuevoUp === 'INSTALADO' && estadoAnteriorUp !== 'INSTALADO' && !cambioTecnico && !esTecnicoNuevo) {
                await this.notificarInstalacionCompletada(eq);
            }

            if (window.appLogin && eq) {
                window.appLogin.registrarEventoAuditoria(
                    'Soporte',
                    'EDITAR_EQUIPO_SOPORTE',
                    `ID: ${eq.id}`,
                    `Editó ficha de ${eq.unidad || 'S/N'} (${eq.cliente || ''} | Estado: ${updates.estadoServicio} | Técnico: ${eq.tecnico || '---'} | Sensores: ${sensoresNuevos.filter(Boolean).join(', ') || 'N/A'})`
                );
            }
            this.abrirDetalles(eq);
            this.renderizar();
        } catch (error) {
            console.error(error);
            alert("Error al guardar en la base de datos.");
            btn.innerText = "Reintentar";
            btn.disabled = false;
        }
    }

    // =========================================================================
    // 3. COMANDOS SMS RÁPIDOS (DETECCIÓN AUTOMÁTICA DE PROTOCOLO SUNTECH)
    // =========================================================================
    detectarProtocoloSuntech(modeloRaw) {
        const m = String(modeloRaw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

        if (/ST4\d/.test(m) || /ST8\d/.test(m) || /ST3\d{3}/.test(m)) {
            return 'UNIVERSAL';
        }
        if (/ST6\d/.test(m)) return 'ST600CMD';
        if (/ST3\d{2}(?!\d)/.test(m)) return 'ST300CMD';
        if (/ST2\d/.test(m)) return 'SA200CMD';

        return 'DESCONOCIDO';
    }

    enviarSMS(accion, eqIdDesdeTarjeta = null) {
        const eq = eqIdDesdeTarjeta
            ? this.equipos.find(e => String(e.id) === String(eqIdDesdeTarjeta))
            : this.equipoSeleccionado;

        if (!eq) return;

        const numero = eq.linea;
        if (!numero || numero === 'SIN NÚMERO') {
            alert("No hay un número vinculado para este equipo.");
            return;
        }

        const marca = String(eq.marca || '').toUpperCase().trim();
        const modelo = String(eq.modelo || '').toUpperCase().trim();
        const id = String(eq.id).trim();
        const esSuntech = marca.includes("SUNTECH") || /ST\s*-?\s*\d/.test(modelo);

        let protoSuntech = null;
        if (esSuntech) {
            protoSuntech = this.detectarProtocoloSuntech(modelo);
            if (protoSuntech === 'DESCONOCIDO') {
                alert(`⚠️ Modelo Suntech no reconocido (${eq.modelo}). Revisa el nombre del modelo en el inventario.`);
                return;
            }
        }

        let comando = "";

        if (accion === 'apagar') {
            if (esSuntech) {
                comando = (protoSuntech === 'UNIVERSAL')
                    ? `CMD;${id};04;01`
                    : `${protoSuntech};${id};02;Enable1`;
            } else if (marca.includes("TELTONIKA")) {
                comando = "  setdigout 1 0";
            }
        } else if (accion === 'encender') {
            if (esSuntech) {
                comando = (protoSuntech === 'UNIVERSAL')
                    ? `CMD;${id};04;02`
                    : `${protoSuntech};${id};02;Disable1`;
            } else if (marca.includes("TELTONIKA")) {
                comando = "  setdigout 0 0";
            }
        } else if (accion === 'reiniciar') {
            if (esSuntech) {
                comando = (protoSuntech === 'UNIVERSAL')
                    ? `CMD;${id};03;03`
                    : `${protoSuntech};${id};02;Reboot`;
            } else if (marca.includes("TELTONIKA")) {
                comando = "  cpureset";
            } else if (marca.includes("RUPTELA")) {
                comando = " reset";
            } else if (marca.includes("CONCOX") || marca.includes("JIMIIOT")) {
                comando = "REBOOT#";
            }
        } else if (accion === 'configuracion') {
            if (esSuntech) {
                comando = (protoSuntech === 'UNIVERSAL')
                    ? `CMD;${id};03;05`
                    : `${protoSuntech};${id};02;PresetA`;
            } else if (marca.includes("TELTONIKA")) {
                comando = "  getparam 2001:;2002:;2003:;2004:;2005:;2006:;1004:";
            } else if (marca.includes("RUPTELA")) {
                comando = " getapn";
            } else if (marca.includes("CONCOX") || marca.includes("JIMIIOT")) {
                comando = "GPRSSET#";
            }
        } else if (accion === 'borrar') {
            if (esSuntech) {
                comando = (protoSuntech === 'UNIVERSAL')
                    ? `CMD;${id};05;02`
                    : `${protoSuntech};${id};02;EraseAll`;
            } else if (marca.includes("RUPTELA")) {
                comando = " delrecords";
            } else if (marca.includes("TELTONIKA")) {
                comando = "  deleterecords";
            }
        } else if (accion === 'comando_plataforma') {
            if (esSuntech) {
                if (protoSuntech === 'UNIVERSAL') {
                    comando = `CMD;${id};01;01`;
                } else {
                    alert(`ℹ️ El modelo ${eq.modelo} (${protoSuntech}) es generación pasada y no soporta el comando SCUTI Universal.`);
                    return;
                }
            } else if (marca.includes("TELTONIKA")) {
                comando = "  web_connect";
            } else if (marca.includes("RUPTELA")) {
                comando = " dmpfconnect";
            }
        }

        if (comando) {
            if (window.appLogin) {
                window.appLogin.registrarEventoAuditoria(
                    'Soporte',
                    'ENVIAR_COMANDO_SMS',
                    `ID: ${eq.id}`,
                    `Comando "${accion.toUpperCase()}" (${comando}) enviado a línea ${numero} (${eq.unidadVisible || eq.unidad})`
                );
            }
            window.open(`sms:${numero}?body=${encodeURIComponent(comando)}`, '_self');
        } else {
            alert(`⚠️ No hay un comando "${accion}" configurado para ${eq.marca} ${eq.modelo}.`);
        }
    }

    enviarComandoDirectoSMS(comandoCodificado) {
        const eq = this.equipoSeleccionado;
        if (!eq) return;

        const numero = eq.linea;
        if (!numero || numero === 'SIN NÚMERO') {
            alert("No hay un número vinculado para este equipo.");
            return;
        }

        const comando = decodeURIComponent(comandoCodificado);
        if (window.appLogin) {
            window.appLogin.registrarEventoAuditoria(
                'Soporte',
                'ENVIAR_COMANDO_SMS',
                `ID: ${eq.id}`,
                `Comando directo IA (${comando}) enviado a línea ${numero} (${eq.unidadVisible || eq.unidad})`
            );
        }
        window.open(`sms:${numero}?body=${encodeURIComponent(comando)}`, '_self');
    }

    // =========================================================================
    // 4. ASISTENTE DE CONFIGURACIÓN PU-K (IA)
    // =========================================================================
    iniciarAsistente() {
        const eq = this.equipoSeleccionado;
        const badgeMarca = document.getElementById('asistente-badge-marca');
        if (badgeMarca) badgeMarca.innerText = eq.marca;

        const contenedorInteractivo = document.getElementById('asistente-interactivo');
        if (contenedorInteractivo) contenedorInteractivo.style.display = 'none';
        const contenedorSugerencias = document.getElementById('asistente-sugerencias');
        if (contenedorSugerencias) contenedorSugerencias.innerHTML = '';

        const inputBuscador = document.getElementById('buscador-asistente');
        if (inputBuscador) {
            inputBuscador.value = '';
            inputBuscador.placeholder = "🐶 Pídele un comando a PU-K y presiona Enter...";
            inputBuscador.style.cssText = "width: 100%; padding: 12px 15px; border-radius: 20px; border: 1px solid #444; background: #222; color: #fff; font-size: 0.95rem; margin-bottom: 15px; outline: none; box-shadow: inset 0 2px 4px rgba(0,0,0,0.5); transition: all 0.3s ease; box-sizing: border-box;";
            inputBuscador.onfocus = () => { inputBuscador.style.border = "1px solid #ffb74d"; };
            inputBuscador.onblur = () => { inputBuscador.style.border = "1px solid #444"; };
            inputBuscador.oninput = null;

            inputBuscador.onkeypress = (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    const pregunta = inputBuscador.value.trim();
                    if (pregunta !== '') {
                        const promptOculto = `El técnico solicita: "${pregunta}". NOTA INTERNA: El equipo en pantalla es Marca: ${eq.marca}, Modelo: ${eq.modelo}, ID: ${eq.id}. Usa esta información para armar el comando correcto en base a tus manuales y reemplaza el {ID}. REGLA DE FORMATO: Cada comando SMS listo para enviar que incluyas en tu respuesta debes envolverlo estrictamente así: [SMS:comando_exacto] (sin espacio extra después de los dos puntos a menos que el comando del manual lleve espacios al inicio, como Teltonika o Ruptela, y sin comillas ni acentos invertidos adentro).`;
                        this.consultarCerebroPUK(promptOculto, {
                            preguntaOriginal: pregunta,
                            marca: eq.marca,
                            modelo: eq.modelo,
                            idEquipo: eq.id,
                            linea: eq.linea
                        });
                        inputBuscador.value = '';
                    }
                }
            };
        }

        this.hablarPUK(`¡Hola! Soy PU-K. Dime qué necesitas hacer con este <b>${eq.marca} ${eq.modelo}</b> y te armaré el comando.`, "normal");

        // Botón para cargar .profile (solo equipos Suntech)
        const esSuntech = `${eq.marca || ''} ${eq.modelo || ''}`.toUpperCase().includes('SUNTECH') || /ST\s*-?\s*\d/i.test(eq.modelo || '');
        let cajaProfile = document.getElementById('contenedor-profile-suntech');

        if (esSuntech && inputBuscador) {
            if (!cajaProfile) {
                cajaProfile = document.createElement('div');
                cajaProfile.id = 'contenedor-profile-suntech';
                cajaProfile.style.cssText = 'margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;';
                inputBuscador.parentNode.insertBefore(cajaProfile, inputBuscador.nextSibling);
            }
            cajaProfile.style.display = 'flex';
            cajaProfile.innerHTML = `
                <input type="file" id="input-profile-suntech" accept=".profile,.txt,.cfg,.xml" style="display: none;" onchange="appSoporte.cargarArchivoProfileSuntech(this)">
                <button type="button" onclick="document.getElementById('input-profile-suntech').click()"
                    style="background: rgba(255, 183, 77, 0.14); color: #ffb74d; border: 1px solid #ffb74d; border-radius: 6px; padding: 7px 12px; cursor: pointer; font-weight: bold; font-size: 0.8rem;">
                    📂 Cargar archivo .profile (SMS)
                </button>
                <span style="color: #777; font-size: 0.75rem;">ID: <b style="color:#ccc;">${eq.id}</b> | Línea: <b style="color:#ccc;">${eq.linea}</b></span>
            `;
        } else if (cajaProfile) {
            cajaProfile.style.display = 'none';
        }
    }

    cargarArchivoProfileSuntech(inputFile) {
        const archivo = inputFile?.files?.[0];
        if (!archivo) return;

        const eq = this.equipoSeleccionado;
        if (!eq) return;

        const lector = new FileReader();
        lector.onload = (e) => {
            const contenido = String(e.target.result || '');
            const comandos = this.extraerComandosDeProfile(contenido, eq.id);
            inputFile.value = '';

            if (comandos.length === 0) {
                this.profileTextoPendiente = contenido;
                const contenedor = document.getElementById('asistente-interactivo');
                if (contenedor) {
                    contenedor.style.display = 'block';
                    contenedor.innerHTML = `
                        <div style="background: #1b1b1b; border: 1px solid #444; border-radius: 8px; padding: 12px; text-align: left;">
                            <div style="color: #ffb74d; font-weight: bold; font-size: 0.85rem; margin-bottom: 6px;">
                                📄 Archivo "${this.escaparHTML(archivo.name)}" leído sin comandos SMS directos
                            </div>
                            <p style="color: #aaa; font-size: 0.78rem; margin: 0 0 10px 0;">
                                Este .profile parece venir en formato de parámetros/XML. Puedes pedirle a PU-K que lo convierta a comandos SMS para el <b>${this.escaparHTML(eq.modelo)}</b> (ID: <b>${this.escaparHTML(eq.id)}</b>):
                            </p>
                            <button type="button" onclick="appSoporte.convertirProfileConIA('${archivo.name.replace(/'/g, '')}')"
                                style="background: #ffb74d; color: #111; border: none; padding: 7px 12px; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 0.8rem;">
                                🐶 Convertir con PU-K IA
                            </button>
                        </div>
                    `;
                }
                return;
            }

            this.comandosProfileActual = comandos.map(cmd => ({ comando: cmd, enviado: false }));
            this.renderizarListaComandosProfile(archivo.name);
            this.hablarPUK(`¡Listo! Extraje <b>${comandos.length} comando(s) SMS</b> de <b>${this.escaparHTML(archivo.name)}</b> con el ID <b>${this.escaparHTML(eq.id)}</b> ya inyectado. Haz clic en cada uno o usa <b>Enviar siguiente</b>.`, 'exito');
        };
        lector.readAsText(archivo);
    }

    extraerComandosDeProfile(contenido, idEquipo) {
        const idLimpio = String(idEquipo || '').trim();
        const lineas = contenido.replace(/\r/g, '\n').split('\n');
        const comandos = [];
        const vistos = new Set();

        const regexSuntech = /\b((?:ST\d{3}|SA\d{3}|CMD|NTW|RPT|EVT|SVC|GSM|SYS|DEV|ADP|MBV|PRS|MNT|RES|REQ|ACK|EMG|ALT|STT|ALV|NPT|GEO|CAN|FMS|OBD|BLE|RFID|ONE|TEM|FUE|IO|IN|OUT|PWR|GPS|GPRS|SERVER|APN|PING)[A-Z0-9,_]*;[^<\n\r"']+)/i;

        lineas.forEach(lineaRaw => {
            const linea = lineaRaw.trim();
            if (!linea || linea.startsWith('#') || linea.startsWith('//')) return;

            const match = linea.match(regexSuntech);
            if (!match) return;

            let cmd = match[1].trim();
            const partes = cmd.split(';');

            if (partes.length >= 3 && idLimpio && idLimpio !== 'N/A') {
                const segId = partes[1].trim();
                if (/^(\d{4,15}|\{ID\}|ID|0+|X+)$/i.test(segId) || segId === '') {
                    partes[1] = idLimpio;
                    cmd = partes.join(';');
                }
            }

            if (!vistos.has(cmd)) {
                vistos.add(cmd);
                comandos.push(cmd);
            }
        });

        return comandos;
    }

    renderizarListaComandosProfile(nombreArchivo = 'archivo.profile') {
        const contenedor = document.getElementById('asistente-interactivo');
        if (!contenedor) return;

        const lista = this.comandosProfileActual || [];
        const enviados = lista.filter(x => x.enviado).length;

        const itemsHTML = lista.map((item, i) => {
            const cmdEnc = encodeURIComponent(item.comando).replace(/'/g, '%27');
            return `
                <div id="profile-cmd-row-${i}" style="display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 9px; border-bottom: 1px solid #262626; background: ${item.enviado ? 'rgba(0, 230, 118, 0.06)' : 'transparent'};">
                    <div style="display: flex; align-items: flex-start; gap: 8px; min-width: 0; flex: 1;">
                        <span style="color: #888; font-size: 0.72rem; font-weight: bold; margin-top: 2px;">${i + 1}.</span>
                        <code style="color: ${item.enviado ? '#81c784' : '#ffb74d'}; font-size: 0.76rem; word-break: break-all; line-height: 1.35;">${this.escaparHTML(item.comando)}</code>
                    </div>
                    <button type="button" id="btn-profile-sms-${i}" onclick="appSoporte.enviarComandoProfile(${i}, '${cmdEnc}')"
                        style="flex-shrink: 0; padding: 4px 9px; border-radius: 5px; cursor: pointer; font-size: 0.72rem; font-weight: bold; border: 1px solid ${item.enviado ? '#00e676' : '#ffb74d'}; background: ${item.enviado ? 'rgba(0,230,118,0.15)' : 'rgba(255,183,77,0.15)'}; color: ${item.enviado ? '#00e676' : '#ffb74d'};">
                        ${item.enviado ? '✅ Enviado' : '📩 SMS'}
                    </button>
                </div>
            `;
        }).join('');

        contenedor.style.display = 'block';
        contenedor.innerHTML = `
            <div style="background: #141414; border: 1px solid #333; border-radius: 8px; overflow: hidden;">
                <div style="padding: 9px 12px; background: #1c1c1c; border-bottom: 1px solid #2c2c2c; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
                    <div>
                        <b style="color: #ffb74d; font-size: 0.82rem;">📄 ${this.escaparHTML(nombreArchivo)}</b>
                        <span id="contador-profile-sms" style="color: #888; font-size: 0.74rem; margin-left: 8px;">(${enviados}/${lista.length} enviados)</span>
                    </div>
                    <div style="display: flex; gap: 6px;">
                        <button type="button" onclick="appSoporte.copiarComandosProfile()"
                            style="background: #2a2a2a; color: #ddd; border: 1px solid #444; border-radius: 5px; padding: 4px 9px; cursor: pointer; font-size: 0.72rem;">
                            📋 Copiar todos
                        </button>
                        <button type="button" id="btn-profile-siguiente" onclick="appSoporte.enviarSiguienteComandoProfile()"
                            style="background: #ff9800; color: #111; border: none; border-radius: 5px; padding: 4px 10px; cursor: pointer; font-size: 0.72rem; font-weight: bold;">
                            ▶ Enviar siguiente
                        </button>
                    </div>
                </div>
                <div style="max-height: 260px; overflow-y: auto;">
                    ${itemsHTML}
                </div>
            </div>
        `;
    }

    enviarComandoProfile(indice, cmdCodificado) {
        const item = this.comandosProfileActual?.[indice];
        if (!item) return;

        item.enviado = true;

        const btn = document.getElementById(`btn-profile-sms-${indice}`);
        if (btn) {
            btn.innerText = '✅ Enviado';
            btn.style.borderColor = '#00e676';
            btn.style.background = 'rgba(0, 230, 118, 0.15)';
            btn.style.color = '#00e676';
        }
        const row = document.getElementById(`profile-cmd-row-${indice}`);
        if (row) row.style.background = 'rgba(0, 230, 118, 0.06)';

        const total = this.comandosProfileActual.length;
        const enviados = this.comandosProfileActual.filter(x => x.enviado).length;
        const cont = document.getElementById('contador-profile-sms');
        if (cont) cont.innerText = `(${enviados}/${total} enviados)`;

        const btnSig = document.getElementById('btn-profile-siguiente');
        if (btnSig && enviados >= total) {
            btnSig.innerText = '✅ Completado';
            btnSig.style.background = '#00c853';
            btnSig.style.color = '#fff';
        }

        this.enviarComandoDirectoSMS(cmdCodificado);
    }

    enviarSiguienteComandoProfile() {
        const idx = (this.comandosProfileActual || []).findIndex(x => !x.enviado);
        if (idx === -1) {
            alert('✅ Ya se abrieron todos los comandos SMS del archivo .profile.');
            return;
        }
        const cmdEnc = encodeURIComponent(this.comandosProfileActual[idx].comando).replace(/'/g, '%27');
        this.enviarComandoProfile(idx, cmdEnc);
    }

    copiarComandosProfile() {
        const texto = (this.comandosProfileActual || []).map(x => x.comando).join('\n');
        if (!texto) return;
        navigator.clipboard.writeText(texto).then(() => {
            alert(`📋 Se copiaron ${this.comandosProfileActual.length} comando(s) al portapapeles.`);
        });
    }

    convertirProfileConIA(nombreArchivo) {
        const eq = this.equipoSeleccionado;
        if (!eq || !this.profileTextoPendiente) return;

        const extracto = this.profileTextoPendiente.slice(0, 12000);
        const prompt = `El técnico subió el archivo "${nombreArchivo}" de SyncTrack para un equipo Suntech Marca: ${eq.marca}, Modelo: ${eq.modelo}, ID: ${eq.id}. Convierte ÚNICAMENTE los parámetros configurados en comandos SMS exactos listos para enviar (reemplazando el ID por ${eq.id}) en una lista numerada. REGLA DE FORMATO: Envuelve cada comando exactamente así: [SMS:comando_exacto].\n\nCONTENIDO DEL ARCHIVO:\n${extracto}`;
        this.consultarCerebroPUK(prompt, { noAprender: true });
    }

    hablarPUK(mensaje, estado = 'normal') {
        let cajaPUK = document.getElementById('puk-dialogo-caja');
        const inputBuscador = document.getElementById('buscador-asistente');

        if (!cajaPUK && inputBuscador) {
            cajaPUK = document.createElement('div');
            cajaPUK.id = 'puk-dialogo-caja';
            cajaPUK.style.cssText = "background: #1e1e1e; border-left: 4px solid #ffb74d; padding: 12px 15px; border-radius: 8px; margin-bottom: 15px; display: flex; align-items: center; gap: 15px; font-size: 0.9em; color: #ccc; box-shadow: 0 4px 6px rgba(0,0,0,0.3); transition: 0.3s ease;";
            inputBuscador.parentNode.insertBefore(cajaPUK, inputBuscador);
        }

        if (!cajaPUK) return;

        const estilosEstado = {
            error: { icono: '🐕‍🦺', color: '#ff4c4c' },
            exito: { icono: '🐾', color: '#4caf50' },
            pensando: { icono: '🐕', color: '#64b5f6' },
            normal: { icono: '🐶', color: '#ffb74d' }
        };
        const { icono, color } = estilosEstado[estado] || estilosEstado.normal;

        cajaPUK.style.borderLeft = `4px solid ${color}`;
        cajaPUK.innerHTML = `
            <span style="font-size: 2.2em; filter: drop-shadow(0 2px 2px rgba(0,0,0,0.5));">${icono}</span>
            <span style="line-height: 1.4; width: 100%;">
                <b style="color: ${color}; font-size: 1.05em;">PU-K dice:</b><br>
                ${mensaje}
            </span>
        `;
    }

    async consultarCerebroPUK(pregunta, meta = null) {
        if (window.appLogin) {
            const eq = this.equipoSeleccionado || {};
            const resumenPedido = String(meta?.preguntaOriginal || pregunta || '')
                .replace(/El técnico solicita:\s*"?/i, '')
                .split('"')[0]
                .trim()
                .slice(0, 120);
            window.appLogin.registrarEventoAuditoria(
                'Soporte',
                'CONSULTAR_CONFIG_PUK',
                eq.id ? `ID: ${eq.id}` : 'Asistente PU-K',
                `Solicitó a PU-K (${eq.marca || ''} ${eq.modelo || ''}): "${resumenPedido}"`
            );
        }
        this.hablarPUK("Revisando mi memoria y manuales técnicos... Dame un momento 🐕", "pensando");

        const payload = { mensaje: pregunta };
        if (meta && typeof meta === 'object') {
            if (meta.preguntaOriginal) payload.preguntaOriginal = meta.preguntaOriginal;
            if (meta.marca) payload.marca = meta.marca;
            if (meta.modelo) payload.modelo = meta.modelo;
            if (meta.idEquipo) payload.idEquipo = meta.idEquipo;
            if (meta.linea) payload.linea = meta.linea;
            if (meta.noAprender) payload.noAprender = true;
        }

        try {
            const peticion = await fetch(this.urls.principal, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify(payload)
            });
            const respuesta = await peticion.json();

            if (respuesta.success) {
                let textoHTML = respuesta.respuesta
                    .replace(/`?\[SMS:([^\]]+)\]`?/g, (match, comando) => {
                        const cmdCodificado = encodeURIComponent(comando).replace(/'/g, "%27");
                        return `<a href="javascript:void(0)" onclick="appSoporte.enviarComandoDirectoSMS('${cmdCodificado}')" title="Clic para abrir en Mensajes SMS" style="display: inline-block; margin: 4px 2px; padding: 5px 10px; background: rgba(255, 183, 77, 0.15); border: 1px solid #ffb74d; border-radius: 6px; color: #ffb74d; font-family: monospace; font-weight: bold; text-decoration: none; cursor: pointer;">📩 ${comando}</a>`;
                    })
                    .replace(/\n/g, '<br>')
                    .replace(/\*\*(.*?)\*\*/g, '<b style="color:#fff;">$1</b>');

                if (respuesta.origen === 'CEREBRO') {
                    textoHTML += `<div style="margin-top:8px; font-size:0.72rem; color:#81c784;">⚡ Respondido desde la memoria aprobada de PU-K</div>`;
                } else if (respuesta.origen === 'IA' && respuesta.pendienteAprobacion) {
                    textoHTML += `<div style="margin-top:8px; font-size:0.72rem; color:#90caf9;">🧠 Respuesta nueva de Gemini (pendiente de aprobación por Admin Supremo)</div>`;
                }

                this.hablarPUK(textoHTML, "exito");
            } else {
                this.hablarPUK("¡Grrr! Hubo un error al pensar: " + respuesta.error, "error");
            }
        } catch (error) {
            console.error(error);
            this.hablarPUK("¡Grrr! No pude conectarme con mi cerebro en la nube. Revisa tu conexión a internet.", "error");
        }
    }

    // =========================================================================
    // 5. CONSULTA Y CONTROL EN VIVO DE TELCEL JASPER
    // =========================================================================
    async consultarJasperLinea(iccidUnidad, containerId = 'jasper-resultado-box') {
        const contenedorResultado = document.getElementById(containerId);
        const spanIccid = document.getElementById('det-iccid');
        const spanImei = document.getElementById('det-imei');

        const iccidFinal = (spanIccid && spanIccid.innerText !== '---' && spanIccid.innerText !== '')
            ? spanIccid.innerText.trim()
            : iccidUnidad;
        const imeiUI = (spanImei && spanImei.innerText !== '---' && spanImei.innerText !== '')
            ? spanImei.innerText.trim()
            : "N/A";

        const sinIccid = (!iccidFinal || iccidFinal === 'N/A' || iccidFinal === 'S/N');
        const sinImei = (!imeiUI || imeiUI === 'N/A' || imeiUI === 'S/N' || imeiUI === '---');

        if (sinIccid && sinImei) {
            if (contenedorResultado) {
                contenedorResultado.innerHTML = '<span style="color: #ff4c4c; display:block; margin-top:15px;">❌ Este equipo no tiene ICCID ni IMEI válidos para buscar en Jasper.</span>';
            }
            return;
        }

        if (contenedorResultado) {
            contenedorResultado.innerHTML = '<span style="color: #ffb74d; display:block; margin-top:15px;">⏳ Consultando satélites de Telcel Jasper... 📡</span>';
        }

        try {
            const respuesta = await fetch(this.urls.jasperConsulta, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: "consultar_jasper",
                    iccid: iccidFinal,
                    imei: imeiUI
                })
            });
            const data = await respuesta.json();

            if (data.error) throw new Error(data.error);

            const eq = this.equipoSeleccionado;
            const lineaNueva = (data.linea && data.linea !== 'Sin dato' && data.linea !== 'N/A') ? String(data.linea).trim() : '';
            const iccidNuevo = (data.iccid && data.iccid !== 'Sin dato' && data.iccid !== 'N/A') ? String(data.iccid).trim() : '';

            const spanDetLinea = document.getElementById('det-linea');
            if (spanDetLinea && lineaNueva) {
                spanDetLinea.innerHTML = `<b style="color:#00e676;">${lineaNueva}</b>`;
            }
            if (spanIccid && iccidNuevo) {
                spanIccid.innerHTML = `<b style="color:#00e676;">${iccidNuevo}</b>`;
            }

            if (eq) {
                const lineaActual = String(eq.linea || '').trim();
                const iccidActual = String(eq.iccid || '').trim();
                const cambioLinea = Boolean(lineaNueva && lineaNueva !== lineaActual);
                const cambioIccid = Boolean(iccidNuevo && iccidNuevo !== iccidActual);

                if (cambioLinea || cambioIccid) {
                    if (cambioLinea) eq.linea = lineaNueva;
                    if (cambioIccid) eq.iccid = iccidNuevo;

                    const updatesAuto = {
                        unidad: eq.unidad,
                        linea: eq.linea,
                        iccid: eq.iccid,
                        imei: eq.imei,
                        marca: eq.marca,
                        modelo: eq.modelo,
                        cliente: eq.cliente,
                        tipoServicio: eq.tipoServicio,
                        estadoServicio: eq.estadoServicio,
                        marcaModeloUnidad: eq.marcaModeloUnidad,
                        anio: eq.anio,
                        numSerie: eq.numSerie
                    };

                    fetch(this.urls.edicionGeneral, {
                        method: 'POST',
                        body: JSON.stringify({ id: eq.id, updates: updatesAuto })
                    })
                    .then(r => r.json())
                    .then(res => {
                        if (res && res.success) {
                            if (window.appLogin && eq) {
                                window.appLogin.registrarEventoAuditoria(
                                    'Jasper',
                                    'AUTOGUARDAR_JASPER',
                                    `ID: ${eq.id}`,
                                    `Autoguardó desde Jasper: Línea ${eq.linea || 'N/A'} | ICCID ${eq.iccid || 'N/A'}`
                                );
                            }
                            console.log(`✅ Línea/ICCID guardados automáticamente para ID ${eq.id}`);
                        } else {
                            console.warn("⚠️ Jasper actualizó en pantalla pero no se pudo guardar en Sheets:", res);
                        }
                    })
                    .catch(err => console.error("❌ Error al autoguardar datos de Jasper:", err));
                }
            }

            const colorEstadoSim = data.estado === 'ACTIVATED' ? '#00e676' : '#f44336';
            const bgEstadoSim = data.estado === 'ACTIVATED' ? 'rgba(0, 230, 118, 0.1)' : 'rgba(244, 67, 54, 0.1)';

            const sesionHTML = data.enSesion
                ? '<span style="background: rgba(0, 230, 118, 0.15); color: #00e676; border: 1px solid rgba(0, 230, 118, 0.3); padding: 3px 8px; border-radius: 12px; font-size: 9px; font-weight: bold; letter-spacing: 0.5px;">🟢 EN SESIÓN</span>'
                : '<span style="background: rgba(244, 67, 54, 0.15); color: #f44336; border: 1px solid rgba(244, 67, 54, 0.3); padding: 3px 8px; border-radius: 12px; font-size: 9px; font-weight: bold; letter-spacing: 0.5px;">🔴 SIN SESIÓN</span>';

            const consumoMB = data.consumoMB !== "No disponible" ? `${data.consumoMB} MB` : "N/A";
            const limiteUso = data.limiteAlcanzado ? '<span style="color:#f44336; font-weight: bold;">⚠️ Alcanzado</span>' : '<span style="color:#aaa;">Normal</span>';
            const bloqueoSIM = '<span style="color:#777; font-style: italic;">Portal web</span>';

            if (contenedorResultado) {
                contenedorResultado.innerHTML = `
                    <div style="background: #1a1a1a; border: 1px solid #333; padding: 15px; border-radius: 8px; font-size: 11px; color: #bbb; box-shadow: inset 0 2px 4px rgba(0,0,0,0.2); text-align: left; margin-top: 15px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                            <div style="display: flex; gap: 8px; align-items: center;">
                                <span style="color: #fff; font-weight: bold; font-size: 13px; letter-spacing: 0.5px;">LÍNEA TELCEL</span>
                                <span style="background: ${bgEstadoSim}; color: ${colorEstadoSim}; border: 1px solid ${colorEstadoSim}; padding: 2px 6px; border-radius: 4px; font-size: 9px; font-weight: bold; letter-spacing: 0.5px;">${data.estado || 'DESCONOCIDO'}</span>
                            </div>
                            <div style="display: flex; gap: 8px; align-items: center;">
                                <span style="color: #90caf9; font-weight: bold; font-size: 12px; background: rgba(144, 202, 249, 0.1); padding: 3px 6px; border-radius: 4px; border: 1px solid rgba(144, 202, 249, 0.2);">📊 ${consumoMB}</span>
                                ${sesionHTML}
                            </div>
                        </div>
                        <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; background: #222; padding: 12px; border-radius: 6px; border: 1px solid #2a2a2a; margin-bottom: 15px;">
                            <div><span style="color: #777;">📞 MSISDN:</span> <b style="color: #fff;">${data.linea || 'N/A'}</b></div>
                            <div><span style="color: #777;">💳 PLAN:</span> <b style="color: #fff;">${data.plan || 'M2MZ1'}</b></div>
                            <div style="grid-column: span 2;"><span style="color: #777;">🏷️ ICCID:</span> <b style="color: #fff; letter-spacing: 0.5px;">${data.iccid}</b></div>
                            <div style="grid-column: span 2;"><span style="color: #777;">📱 IMEI RED:</span> <b style="color: #fff; letter-spacing: 0.5px;">${data.imeiRed || imeiUI}</b></div>
                            <div><span style="color: #777;">🚫 LÍMITE:</span> ${limiteUso}</div>
                            <div><span style="color: #777;">🔐 BLOQUEO:</span> ${bloqueoSIM}</div>
                        </div>
                        <div style="display: flex; gap: 10px;">
                            <button onclick="appSoporte.cambiarEstadoSim('${data.iccid}', 'ACTIVATED', '${containerId}')"
                                    style="flex: 1; background: rgba(0, 200, 83, 0.1); color: #00e676; border: 1px solid #00c853; padding: 8px; border-radius: 6px; cursor: pointer; font-size: 10px; font-weight: bold; text-transform: uppercase; transition: all 0.2s ease;"
                                    onmouseover="this.style.background='#00c853'; this.style.color='#fff';"
                                    onmouseout="this.style.background='rgba(0, 200, 83, 0.1)'; this.style.color='#00e676';">
                                ▶ ACTIVAR SIM
                            </button>
                            <button onclick="appSoporte.cambiarEstadoSim('${data.iccid}', 'DEACTIVATED', '${containerId}')"
                                    style="flex: 1; background: rgba(244, 67, 54, 0.1); color: #f44336; border: 1px solid #d32f2f; padding: 8px; border-radius: 6px; cursor: pointer; font-size: 10px; font-weight: bold; text-transform: uppercase; transition: all 0.2s ease;"
                                    onmouseover="this.style.background='#d32f2f'; this.style.color='#fff';"
                                    onmouseout="this.style.background='rgba(244, 67, 54, 0.1)'; this.style.color='#f44336';">
                                ⏹ DESACTIVAR SIM
                            </button>
                        </div>
                    </div>
                `;
            }
        } catch (error) {
            if (contenedorResultado) {
                contenedorResultado.innerHTML = `<span style="color: #ff4c4c; display: block; margin-top: 15px;">❌ Detalle del Error: <b>${error.message}</b></span>`;
            }
        }
    }

    async cambiarEstadoSim(iccidUnidad, nuevoEstado, containerId = 'jasper-resultado-box') {
        const accionTexto = nuevoEstado === 'ACTIVATED' ? 'ACTIVAR' : 'DESACTIVAR';
        if (!confirm(`⚠️ ¿Estás seguro de que deseas ${accionTexto} la línea con ICCID: ${iccidUnidad} en la red de Telcel?`)) {
            return;
        }

        const contenedorResultado = document.getElementById(containerId);
        if (contenedorResultado) {
            contenedorResultado.innerHTML = `<span style="color: #ffb74d; display:block; margin-top:15px;">⏳ Enviando orden de ${accionTexto} a Telcel Jasper... 📡</span>`;
        }

        try {
            const respuesta = await fetch(this.urls.principal, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: "cambiar_estado_jasper",
                    iccid: iccidUnidad,
                    estado: nuevoEstado
                })
            });
            const data = await respuesta.json();

            if (data.error) throw new Error(data.error);

            alert(`✅ ¡Éxito! La línea ha sido cambiada a ${nuevoEstado}.`);
            this.consultarJasperLinea(iccidUnidad, containerId);
        } catch (error) {
            console.error("Error cambiando estado:", error);
            alert(`❌ Error real al cambiar estado:\n\n${error.message}`);
            if (contenedorResultado) {
                contenedorResultado.innerHTML = `<span style="color: #ff4c4c; display: block; margin-top: 15px;">❌ Detalle del Error: <b>${error.message}</b></span>`;
            }
        }
    }

    // =========================================================================
    // 6. DEVOLUCIÓN DE EQUIPO A STOCK Y ELIMINACIÓN DEFINITIVA
    // =========================================================================
    async devolverAStock() {
        const eq = this.equipoSeleccionado;
        if (!eq) return;

        if (!confirm(`📦 ¿Estás seguro de devolver el equipo con ID: ${eq.id} al Inventario de Stock?\n\nSu estado cambiará automáticamente a USADO y se registrará con la fecha de hoy.`)) {
            return;
        }

        try {
            const peticion = await fetch(this.urls.principal, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: "devolver_salida_a_stock",
                    idEquipo: eq.id
                })
            });
            const respuesta = await peticion.json();

            if (respuesta.success) {
                alert(`✅ ¡Éxito! ${respuesta.mensaje}`);
                this.cerrarDetalles();
                this.iniciar();
                if (window.appStock) window.appStock.cargarDatos();
            } else {
                alert("❌ Error: " + respuesta.error);
            }
        } catch (error) {
            alert("❌ Falla de red al intentar devolver el equipo.");
        }
    }

    async eliminarEquipoDefinitivo() {
        const eq = this.equipoSeleccionado;
        if (!eq) return;

        const confirmado = confirm(
            `¿Estás seguro de eliminar este equipo (${eq.unidadVisible || eq.unidad} | ID: ${eq.id})?\n\nSe eliminará definitivamente del inventario.`
        );
        if (!confirmado) return;

        try {
            const peticion = await fetch(this.urls.principal, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: 'eliminar_equipo_salida',
                    idEquipo: eq.id,
                    imeiEquipo: eq.imei,
                    unidad: eq.unidadVisible || eq.unidad,
                    cliente: eq.clienteVisible || eq.cliente,
                    usuarioCorreo: window.appLogin?.obtenerUsuarioActual()?.correo || '',
                    usuarioNombre: window.appLogin?.obtenerUsuarioActual()?.nombre || ''
                })
            });
            const respuesta = await peticion.json();

            if (respuesta.success) {
                if (window.appLogin) {
                    window.appLogin.registrarEventoAuditoria(
                        'Soporte',
                        'ELIMINAR_EQUIPO_SALIDA',
                        `ID: ${eq.id}`,
                        `Eliminó definitivamente de Salidas: ${eq.unidadVisible || eq.unidad} (${eq.marca} ${eq.modelo} | IMEI: ${eq.imei})`
                    );
                }
                alert(`✅ ${respuesta.mensaje}`);
                this.cerrarDetalles();
                this.iniciar();
            } else {
                alert('❌ Error al eliminar: ' + respuesta.error);
            }
        } catch (error) {
            console.error(error);
            alert('❌ Error de red al intentar eliminar el equipo.');
        }
    }

    // =========================================================================
    // 7. REINICIO MASIVO POR SMS (BOTÓN FLOTANTE SOLO EN SOPORTE)
    // =========================================================================
    crearBotonReinicioMasivo() {
        if (document.getElementById('btn-reinicio-masivo-flotante')) return;

        const btn = document.createElement('button');
        btn.id = 'btn-reinicio-masivo-flotante';
        btn.title = 'Reinicio masivo SMS (Equipos INSTALADO)';
        btn.innerHTML = `<img src="img/puka-pc.png" alt="Reinicio Masivo" style="width: 100%; height: 100%; object-fit: cover; display: block; pointer-events: none;">`;
        btn.style.cssText = `
            position: fixed;
            bottom: 115px;
            right: 25px;
            width: 64px;
            height: 64px;
            padding: 0;
            overflow: hidden;
            border-radius: 50%;
            background: #ffb74d;
            border: 2px solid #ffb74d;
            cursor: pointer;
            box-shadow: 0 4px 15px rgba(255, 183, 77, 0.35);
            z-index: 999;
            display: none;
            align-items: center;
            justify-content: center;
            transition: transform 0.2s ease, box-shadow 0.2s ease;
        `;
        btn.onmouseover = () => {
            btn.style.transform = 'scale(1.08)';
            btn.style.boxShadow = '0 6px 20px rgba(255, 183, 77, 0.55)';
        };
        btn.onmouseout = () => {
            btn.style.transform = 'scale(1)';
            btn.style.boxShadow = '0 4px 15px rgba(255, 183, 77, 0.35)';
        };
        btn.onclick = () => this.abrirModalReinicioMasivo();

        document.body.appendChild(btn);

        const vistaSoporte = document.getElementById('vista-soporte');
        if (vistaSoporte && !vistaSoporte.classList.contains('vista-oculta')) {
            btn.style.display = 'flex';
        }
    }

    obtenerComandoReinicio(eq) {
        const marca = String(eq.marca || '').toUpperCase().trim();
        const modelo = String(eq.modelo || '').toUpperCase().trim();
        const id = String(eq.id || '').trim();
        const esSuntech = marca.includes("SUNTECH") || /ST\s*-?\s*\d/.test(modelo);

        if (esSuntech) {
            const proto = this.detectarProtocoloSuntech(modelo);
            if (proto === 'DESCONOCIDO') return '';
            return (proto === 'UNIVERSAL') ? `CMD;${id};03;03` : `${proto};${id};02;Reboot`;
        }
        if (marca.includes("TELTONIKA")) return "  cpureset";
        if (marca.includes("RUPTELA")) return " reset";
        if (marca.includes("CONCOX") || marca.includes("JIMIIOT")) return "REBOOT#";
        return '';
    }

    abrirModalReinicioMasivo(soloFiltrados = null) {
        const hayFiltro = this.Actual.trim() !== '';
        const usarFiltro = (soloFiltrados !== null) ? soloFiltrados : hayFiltro;
        const query = this.Actual.toLowerCase().trim();

        const baseEquipos = this.equipos.filter(eq => {
            const estado = String(eq.estadoServicioVisible || eq.estadoServicio || '').toUpperCase().trim();
            if (estado !== 'INSTALADO') return false;
            if (usarFiltro && query !== '') {
                return Object.values(eq).some(v => String(v).toLowerCase().includes(query));
            }
            return true;
        });

        this.colaReinicio = [];
        let omitidos = 0;

        baseEquipos.forEach(eq => {
            const numero = String(eq.linea || '').trim();
            const comando = this.obtenerComandoReinicio(eq);
            if (!numero || numero === 'SIN NÚMERO' || !comando) {
                omitidos++;
                return;
            }
            this.colaReinicio.push({
                unidad: eq.unidadVisible || eq.unidad,
                cliente: eq.clienteVisible || eq.cliente,
                marcaModelo: `${eq.marca} ${eq.modelo}`,
                numero,
                comando,
                enviado: false
            });
        });

        let modal = document.getElementById('modal-reinicio-masivo');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'modal-reinicio-masivo';
            modal.style.cssText = `
                position: fixed; inset: 0; background: rgba(0,0,0,0.8);
                z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 15px;
            `;
            document.body.appendChild(modal);
        }

        const filasHTML = this.colaReinicio.map((item, i) => `
            <tr id="fila-masivo-${i}" style="border-bottom: 1px solid #2a2a2a;">
                <td style="padding: 8px; color: #ffb74d; font-weight: bold;">${item.unidad}<br><span style="color:#888; font-size:10px; font-weight:normal;">${item.cliente}</span></td>
                <td style="padding: 8px; color: #ddd;">${item.marcaModelo}</td>
                <td style="padding: 8px; color: #90caf9; font-family: monospace;">${item.numero}</td>
                <td style="padding: 8px; color: #aaa; font-family: monospace; font-size: 11px;">${item.comando}</td>
                <td style="padding: 8px; text-align: center;">
                    <button id="btn-item-masivo-${i}" onclick="appSoporte.enviarItemColaReinicio(${i})"
                        style="background: rgba(255,152,0,0.15); color: #ffb74d; border: 1px solid #ff9800; padding: 5px 10px; border-radius: 5px; cursor: pointer; font-size: 11px; font-weight: bold;">
                        📩 Enviar
                    </button>
                </td>
            </tr>
        `).join('');

        modal.innerHTML = `
            <div style="background: #161616; border: 1px solid #333; border-radius: 12px; width: 100%; max-width: 780px; max-height: 85vh; display: flex; flex-direction: column; overflow: hidden; color: #eee;">
                <div style="padding: 15px 20px; border-bottom: 1px solid #2a2a2a; display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <h3 style="margin: 0; color: #ffb74d;">🔄 Reinicio Masivo SMS (Equipos INSTALADO)</h3>
                        <small style="color: #999;">Listos: <b>${this.colaReinicio.length}</b> ${omitidos > 0 ? `| Omitidos (sin línea/comando): ${omitidos}` : ''}</small>
                    </div>
                    <button onclick="document.getElementById('modal-reinicio-masivo').remove()" style="background: none; border: none; color: #aaa; font-size: 20px; cursor: pointer;">✖</button>
                </div>

                ${hayFiltro ? `
                <div style="padding: 10px 20px; background: #1e1e1e; border-bottom: 1px solid #2a2a2a; display: flex; gap: 10px; align-items: center; font-size: 12px;">
                    <span>Filtro activo: <b style="color:#ffb74d;">"${this.escaparHTML(this.Actual)}"</b></span>
                    <button onclick="appSoporte.abrirModalReinicioMasivo(true)" style="padding: 4px 10px; border-radius: 5px; cursor: pointer; border: 1px solid #ffb74d; background: ${usarFiltro ? '#ffb74d' : 'transparent'}; color: ${usarFiltro ? '#111' : '#ffb74d'}; font-weight: bold;">Solo filtrados</button>
                    <button onclick="appSoporte.abrirModalReinicioMasivo(false)" style="padding: 4px 10px; border-radius: 5px; cursor: pointer; border: 1px solid #ffb74d; background: ${!usarFiltro ? '#ffb74d' : 'transparent'}; color: ${!usarFiltro ? '#111' : '#ffb74d'}; font-weight: bold;">Todos los INSTALADO</button>
                </div>` : ''}

                <div style="overflow-y: auto; flex: 1; padding: 10px 20px;">
                    ${this.colaReinicio.length === 0
                        ? '<p style="text-align:center; color:#888; padding: 30px;">No hay equipos INSTALADO con número y comando válido.</p>'
                        : `<table style="width: 100%; border-collapse: collapse; font-size: 12px;">
                            <thead>
                                <tr style="color: #888; text-align: left; border-bottom: 1px solid #333;">
                                    <th style="padding: 8px;">Unidad / Cliente</th>
                                    <th style="padding: 8px;">Equipo</th>
                                    <th style="padding: 8px;">Línea</th>
                                    <th style="padding: 8px;">Comando</th>
                                    <th style="padding: 8px; text-align: center;">Acción</th>
                                </tr>
                            </thead>
                            <tbody>${filasHTML}</tbody>
                        </table>`
                    }
                </div>

                <div style="padding: 15px 20px; border-top: 1px solid #2a2a2a; display: flex; justify-content: space-between; align-items: center; gap: 10px; background: #1a1a1a;">
                    <span id="contador-cola-masivo" style="font-size: 12px; color: #aaa;">Enviados: 0 / ${this.colaReinicio.length}</span>
                    <button id="btn-siguiente-cola" onclick="appSoporte.enviarSiguienteColaReinicio()" ${this.colaReinicio.length === 0 ? 'disabled' : ''}
                        style="background: #ff9800; color: #111; border: none; padding: 10px 18px; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 13px;">
                        ▶ Enviar siguiente SMS (1/${this.colaReinicio.length})
                    </button>
                </div>
            </div>
        `;
    }

    enviarItemColaReinicio(indice) {
        const item = this.colaReinicio[indice];
        if (!item) return;

        item.enviado = true;

        const btnItem = document.getElementById(`btn-item-masivo-${indice}`);
        if (btnItem) {
            btnItem.innerText = '✅ Enviado';
            btnItem.style.background = 'rgba(0, 230, 118, 0.15)';
            btnItem.style.color = '#00e676';
            btnItem.style.borderColor = '#00e676';
        }

        const total = this.colaReinicio.length;
        const enviados = this.colaReinicio.filter(x => x.enviado).length;
        const contador = document.getElementById('contador-cola-masivo');
        if (contador) contador.innerText = `Enviados: ${enviados} / ${total}`;

        const btnSig = document.getElementById('btn-siguiente-cola');
        if (btnSig) {
            if (enviados >= total) {
                btnSig.innerText = '✅ Cola completada';
                btnSig.style.background = '#00c853';
                btnSig.style.color = '#fff';
            } else {
                btnSig.innerText = `▶ Enviar siguiente SMS (${enviados + 1}/${total})`;
            }
        }
        if (window.appLogin) {
            window.appLogin.registrarEventoAuditoria(
                'Soporte',
                'ENVIAR_COMANDO_SMS',
                item.unidad,
                `Reinicio masivo (${item.comando}) enviado a línea ${item.numero} (${item.cliente})`
            );
        }
        window.open(`sms:${item.numero}?body=${encodeURIComponent(item.comando)}`, '_self');
    }

    enviarSiguienteColaReinicio() {
        const siguienteIdx = this.colaReinicio.findIndex(item => !item.enviado);
        if (siguienteIdx === -1) {
            alert('✅ Ya se abrieron los SMS de todos los equipos de la lista.');
            return;
        }
        this.enviarItemColaReinicio(siguienteIdx);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.appSoporte = new SoporteTecnico();
});
