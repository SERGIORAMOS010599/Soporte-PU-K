// js/diagnostico.js

class DiagnosticoEnVivo {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.urlAppsScript = "https://script.google.com/macros/s/AKfycbxechSb9x2TtDrI_E8egBEkGjZOOFGMXNl5UiBjB9s8n_hJwH6qGHe5aEMMENaEO39H/exec";
        this.equiposConFalla = [];
        this.clientesUnicos = [];
        this.diagnosticosGuardados = {};
        this.seguimientosGuardados = {};
        this.analisisEnProgreso = false;

        this.triaje = {
            'NODATA (NOGPS)': { color: '#ffeb3b', mensaje: '⚠️ Sin señal GPS. Posible vehículo bajo techo, antena desconectada o módulo GPS dañado.' },
            'NODATA (NOPOWER)': { color: '#ff9800', mensaje: '🔴 Sin alimentación. Batería desconectada, fusible fundido o equipo saboteado.' },
            'NODATA (INSTALL)': { color: '#9c27b0', mensaje: '🟣 Equipo en modo instalación. No ha reportado su primera posición.' },
            'OK (NOPOWER)': { color: '#ff9800', mensaje: '🟠 Reportando con batería de respaldo. Sin corriente principal.' },
            'DESCONOCIDO': { color: '#f44336', mensaje: '❌ Estado desconocido. Requiere revisión manual profunda.' }
        };

        this.renderizarEstructura();
        this.activarBuscadorGlobal();
        this.cargarDiagnosticosGuardados();
        this.cargarSeguimientosGuardados();
    }

    normalizarId(valor) {
        return String(valor || '').replace(/\.0$/, '').replace(/\s+/g, '').replace(/^0+/, '').toLowerCase();
    }

    obtenerDiagnosticoClientePorEstado(estado) {
        const estadoUp = String(estado || '').trim().toUpperCase();
        if (estadoUp === 'NODATA (NOPOWER)') {
            return 'Se detectó una interrupción en la alimentación eléctrica principal de la unidad, lo que ocasionó el agotamiento de la batería de respaldo del equipo GPS. Se recomienda programar una revisión física para verificar la batería del vehículo, fusibles y conexiones eléctricas.';
        }
        if (estadoUp === 'NODATA (NOGPS)') {
            return 'El equipo mantiene comunicación con la plataforma, pero presenta pérdida de señal satelital (GPS). Esto suele ocurrir cuando la unidad permanece bajo techo, en sótanos o zonas con obstrucción. Se sugiere confirmar si el vehículo se encuentra a cielo abierto; de persistir, se requerirá revisión técnica de la antena.';
        }
        if (estadoUp === 'NODATA') {
            return 'La unidad presenta una interrupción en la transmisión de datos hacia la plataforma. Nuestro equipo de soporte realizará pruebas de enlace y restablecimiento remoto; en caso de no recuperar señal, se coordinará una revisión técnica en campo.';
        }
        if (estadoUp === 'NODATA (INSTALL)') {
            return 'El dispositivo se encuentra en proceso de instalación y aún no registra su primera transmisión válida en plataforma. Se está validando la configuración inicial para concluir el alta del servicio.';
        }
        if (estadoUp === 'OK (NOPOWER)') {
            return 'La unidad continúa reportando en plataforma, pero operando únicamente con su batería interna de respaldo debido a una pérdida de corriente principal. Se recomienda revisar a la brevedad el sistema eléctrico y fusibles del vehículo para evitar la pérdida total de comunicación.';
        }
        return `La unidad presenta una intermitencia en su reporte hacia la plataforma (${estado || 'Sin estatus'}). Nuestro equipo de soporte técnico se encuentra evaluando el caso para indicar los pasos a seguir.`;
    }

    parsearFechaAnalisis(fechaStr) {
        if (!fechaStr) return null;
        const match = String(fechaStr).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
        if (match) {
            const dia = parseInt(match[1], 10);
            const mes = parseInt(match[2], 10) - 1;
            const anio = parseInt(match[3], 10);
            const hora = match[4] ? parseInt(match[4], 10) : 0;
            const min = match[5] ? parseInt(match[5], 10) : 0;
            return new Date(anio, mes, dia, hora, min).getTime();
        }
        const parsed = Date.parse(fechaStr);
        return isNaN(parsed) ? null : parsed;
    }

    // ==========================================
    // 1. CARGA DE DIAGNÓSTICOS GUARDADOS EN SHEETS
    // ==========================================
    async cargarDiagnosticosGuardados() {
        try {
            const respuesta = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ accion: 'obtener_diagnosticos' })
            });
            const data = await respuesta.json();
            if (data.success && data.diagnosticos) {
                const mapaNormalizado = {};
                Object.keys(data.diagnosticos).forEach(k => {
                    const norm = this.normalizarId(k);
                    if (norm) mapaNormalizado[norm] = data.diagnosticos[k];
                });
                this.diagnosticosGuardados = mapaNormalizado;
                this.aplicarDiagnosticosGuardadosAEquipos();
                if (this.equiposConFalla.length > 0) {
                    this.renderizarTarjetas();
                }
            }
        } catch (error) {
            console.error("No se pudieron cargar los diagnósticos guardados:", error);
        }
    }

    aplicarDiagnosticosGuardadosAEquipos() {
        this.equiposConFalla.forEach(u => {
            const clave = this.normalizarId(u._idSerie);
            const guardado = this.diagnosticosGuardados[clave];
            if (guardado && guardado.diagnostico) {
                u._diagnosticoRaw = guardado.diagnostico;
                u._diagnosticoIA = guardado.diagnostico.replace(/\[BOTON:\s*[^\]]+\]/gi, '').trim();
                u._diagnosticoCliente = guardado.diagnosticoCliente || this.obtenerDiagnosticoClientePorEstado(u._estado);
                u._fechaAnalisis = guardado.fecha || '';
                u._estadoGuardado = guardado.estado || '';
            } else {
                u._diagnosticoCliente = this.obtenerDiagnosticoClientePorEstado(u._estado);
            }
        });
    }

    // ==========================================
    // 2. CONEXIÓN AL BUSCADOR UNIVERSAL
    // ==========================================
    activarBuscadorGlobal() {
        const buscador = document.getElementById('buscador-global');
        const btnLimpiar = document.getElementById('btn-limpiar-busqueda');

        if (buscador) {
            buscador.addEventListener('input', () => {
                if (document.getElementById('vista-diagnostico').classList.contains('vista-activa')) {
                    this.renderizarTarjetas();
                }
            });
        }

        if (btnLimpiar) {
            btnLimpiar.addEventListener('click', () => {
                setTimeout(() => {
                    if (document.getElementById('vista-diagnostico').classList.contains('vista-activa')) {
                        this.renderizarTarjetas();
                    }
                }, 50);
            });
        }
    }

    actualizarDatos(datosMapon) {
        if (!datosMapon || datosMapon.length === 0) return;

        const extraer = (unidad, posibles) => {
            for (let n of posibles) {
                let nLimpio = String(n).replace(/[^a-z0-9]/gi, "").toLowerCase();
                for (let k in unidad) {
                    let kLimpio = String(k).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/gi, "").toLowerCase();
                    if (kLimpio === nLimpio || kLimpio.includes(nLimpio)) return unidad[k];
                }
            }
            return null;
        };

        const encabezadosIgnorados = [
            "ONLINE STATUS", "ESTADO", "STATUS", "ESTADO EN LÍNEA", "ESTADO EN LINEA",
            "ESTADO DE CONEXIÓN", "ESTADO DE CONEXION", "ESTADO ONLINE"
        ];
        const economicosEncabezado = ["ECONOMICO", "ECONÓMICO", "NAME", "UNIDAD", "VEHICLE"];

        let equiposFiltrados = datosMapon.filter(unidad => {
            let estado = extraer(unidad, ["onlinestatus", "estado", "columna14"]);
            let eLimpio = (estado || "").toString().trim().toUpperCase();

            let eco = extraer(unidad, ["economico", "name", "unidad", "columna1"]);
            let ecoLimpio = (eco || "").toString().trim().toUpperCase();

            if (encabezadosIgnorados.includes(eLimpio) || economicosEncabezado.includes(ecoLimpio)) {
                return false;
            }

            return eLimpio !== "OK" && eLimpio !== "OK (NOGPS)" && eLimpio !== "" && eLimpio !== "SIN ASIGNAR" && eLimpio !== "DESCONOCIDO";
        });

        this.equiposConFalla = equiposFiltrados.map(unidad => {
            const estadoUnidad = extraer(unidad, ["onlinestatus", "estado", "columna14"]) || 'Desconocido';
            return {
                ...unidad,
                _compania: extraer(unidad, ["compania", "company", "cliente", "columna0"]) || 'Sin asignar',
                _economico: extraer(unidad, ["economico", "name", "unidad", "columna1"]) || 'S/N',
                _idSerie: extraer(unidad, ["numdeserie", "serie", "imei", "iddisp", "columna10", "columna8", "columna6"]) || 'S/N',
                _estado: estadoUnidad,
                _ultimoReporte: extraer(unidad, ["lastdatareceived", "ultimoreporte", "reporte", "columna15"]) || 'Sin fecha',
                _marca: extraer(unidad, ["marca", "vehiclebrand", "columna2"]) || '-',
                _modelo: extraer(unidad, ["modelo", "vehiclemodel", "columna3"]) || '-',
                _diagnosticoRaw: '',
                _diagnosticoIA: 'Pendiente de análisis',
                _diagnosticoCliente: this.obtenerDiagnosticoClientePorEstado(estadoUnidad),
                _fechaAnalisis: '',
                _estadoGuardado: ''
            };
        });

        this.aplicarDiagnosticosGuardadosAEquipos();

        this.clientesUnicos = [...new Set(this.equiposConFalla.map(u => u._compania))].sort();
        this.actualizarDropdownClientes();

        this.renderizarTarjetas();
    }

    actualizarDropdownClientes() {
        const select = document.getElementById('diag-cliente-filter');
        if (!select) return;

        const valorActual = select.value;

        select.innerHTML = '<option value="TODOS">🏢 Todos los clientes</option>';
        this.clientesUnicos.forEach(cliente => {
            const opt = document.createElement('option');
            opt.value = cliente;
            opt.innerText = cliente;
            select.appendChild(opt);
        });

        if (this.clientesUnicos.includes(valorActual)) {
            select.value = valorActual;
        }
    }

    renderizarEstructura() {
        if (!this.container) return;
        this.container.innerHTML = `
            <div style="padding: 20px;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 1px solid #333; padding-bottom: 15px; flex-wrap: wrap; gap: 15px;">
                    <div>
                        <h2 style="color: #ffb74d; margin: 0; display: flex; align-items: center; gap: 10px;">
                            <span style="font-size: 1.5rem;">🩺</span> Centro de Diagnóstico PU-K
                        </h2>
                        <p style="color: #888; margin: 5px 0 0 0; font-size: 0.9rem;">Diagnósticos técnicos estructurados y reportes formales para cliente.</p>
                    </div>
                    
                    <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
                        <select id="diag-cliente-filter" onchange="window.appDiagnostico.renderizarTarjetas()" style="background: #222; color: #fff; border: 1px solid #444; padding: 10px 15px; border-radius: 8px; outline: none; cursor: pointer; font-family: inherit; font-size: 0.9rem;">
                            <option value="TODOS">🏢 Todos los clientes</option>   
                        </select>
                        <button id="btn-seguimiento-cliente" onclick="window.appDiagnostico.abrirModalSeguimientoCliente()" style="display: none; background: #1565c0; color: #fff; border: 1px solid #42a5f5; padding: 10px 16px; border-radius: 8px; font-weight: bold; cursor: pointer; align-items: center; gap: 8px;">
                            📋 Seguimiento cliente
                        </button>
                        <button id="btn-descargar-excel-diag" onclick="window.appDiagnostico.descargarExcelFiltrado()" style="background: #2e7d32; color: #fff; border: 1px solid #4caf50; padding: 10px 16px; border-radius: 8px; font-weight: bold; cursor: pointer; display: flex; align-items: center; gap: 8px;">
                            📥 Descargar Excel
                        </button>

                        <button id="btn-iniciar-analisis" onclick="window.appDiagnostico.iniciarAnalisisEnCola()" style="background: #ffb74d; color: #111; border: none; padding: 10px 20px; border-radius: 8px; font-weight: bold; cursor: pointer; display: flex; align-items: center; gap: 8px; transition: transform 0.2s; box-shadow: 0 4px 10px rgba(255, 183, 77, 0.3);">
                            ▶ Iniciar Análisis Inteligente
                        </button>
                    </div>
                </div>
                
                <div style="display: flex; gap: 15px; margin-bottom: 20px;">
                    <div style="background: #1a1a1a; padding: 15px; border-radius: 8px; border: 1px solid #333; flex: 1; text-align: center;">
                        <div style="font-size: 2rem; font-weight: bold; color: #f44336;" id="diag-count-total">0</div>
                        <div style="color: #888; font-size: 0.8rem; text-transform: uppercase;">Equipos Caídos (Filtro Actual)</div>
                    </div>
                    <div style="background: #1a1a1a; padding: 15px; border-radius: 8px; border: 1px solid #333; flex: 1; text-align: center;">
                        <div style="font-size: 2rem; font-weight: bold; color: #4caf50;" id="diag-count-resueltos">0</div>
                        <div style="color: #888; font-size: 0.8rem; text-transform: uppercase;">Analizados por PU-K</div>
                    </div>
                </div>

                <div id="contenedor-tarjetas-falla" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); gap: 15px;">
                    <p style="color: #666; width: 100%; text-align: center; grid-column: 1 / -1; padding: 40px;">Esperando datos de Mapon...</p>
                </div>
            </div>

            <!-- MODAL DIAGNÓSTICO CLIENTE -->
            <div id="modal-diag-cliente" style="display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.75); z-index: 9999; align-items: center; justify-content: center; padding: 20px;" onclick="if(event.target.id==='modal-diag-cliente') window.appDiagnostico.cerrarModalCliente()">
                <div style="background: #181818; border: 1px solid #ffb74d; border-radius: 10px; max-width: 560px; width: 100%; overflow: hidden; box-shadow: 0 12px 35px rgba(0,0,0,0.6);">
                    <div style="padding: 14px 18px; background: #222; border-bottom: 1px solid #333; display: flex; justify-content: space-between; align-items: center;">
                        <h3 style="margin: 0; color: #ffb74d; font-size: 1.05rem;">👤 Diagnóstico para Cliente</h3>
                        <button onclick="window.appDiagnostico.cerrarModalCliente()" style="background: transparent; border: none; color: #aaa; font-size: 1.3rem; cursor: pointer; line-height: 1;">&times;</button>
                    </div>
                    <div id="modal-diag-cliente-body" style="padding: 18px; color: #ddd; font-size: 0.9rem; line-height: 1.5;"></div>
                    <div style="padding: 12px 18px; background: #141414; border-top: 1px solid #333; display: flex; justify-content: flex-end; gap: 10px;">
                        <button id="btn-copiar-diag-cliente" onclick="window.appDiagnostico.copiarDiagnosticoCliente()" style="background: #2e7d32; color: #fff; border: 1px solid #4caf50; padding: 8px 14px; border-radius: 6px; cursor: pointer; font-weight: bold;">
                            📋 Copiar para Cliente
                        </button>
                        <button onclick="window.appDiagnostico.cerrarModalCliente()" style="background: #333; color: #fff; border: 1px solid #555; padding: 8px 14px; border-radius: 6px; cursor: pointer;">
                            Cerrar
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    obtenerEquiposFiltradosActuales() {
        const buscador = document.getElementById('buscador-global');
        const termino = buscador ? buscador.value.toLowerCase().trim() : '';

        const selectCliente = document.getElementById('diag-cliente-filter');
        const clienteFiltro = selectCliente ? selectCliente.value : 'TODOS';

        let equiposAFiltrar = this.equiposConFalla;

        if (clienteFiltro !== 'TODOS') {
            equiposAFiltrar = equiposAFiltrar.filter(u => u._compania === clienteFiltro);
        }

        if (termino !== '') {
            equiposAFiltrar = equiposAFiltrar.filter(u => {
                let textoUnidad = Object.values(u).join(' ').toLowerCase();
                return textoUnidad.includes(termino);
            });
        }

        return { equiposAFiltrar, clienteFiltro };
    }

    formatearRespuestaIAHTML(textoGemini, idSerie, fechaAnalisis) {
        const regexBotones = /\[BOTON:\s*([^\]]+)\]/gi;
        let botonesHTML = '';
        let match;

        while ((match = regexBotones.exec(textoGemini)) !== null) {
            let comando = match[1].trim().toLowerCase();
            let colorBase = '#ffb74d';
            let icono = '📡';

            if (comando === 'reiniciar') { colorBase = '#f57c00'; icono = '⟳'; }
            if (comando === 'configuracion') { colorBase = '#ffb74d'; icono = '⚙️'; }
            if (comando === 'apagar') { colorBase = '#d32f2f'; icono = '⏻'; }
            if (comando === 'encender') { colorBase = '#388e3c'; icono = '⏻'; }

            botonesHTML += `
                <button onclick="appSoporte.enviarSMS('${comando}', '${idSerie}')" style="background: ${colorBase}20; color: ${colorBase}; border: 1px solid ${colorBase}; padding: 6px 12px; border-radius: 4px; cursor: pointer; font-size: 0.8rem; font-weight: bold; width: 100%; transition: 0.2s; margin-top: 8px;" onmouseover="this.style.background='${colorBase}'; this.style.color='#111';" onmouseout="this.style.background='${colorBase}20'; this.style.color='${colorBase}';">
                    ${icono} ENVIAR SMS: ${comando.toUpperCase()}
                </button>
            `;
        }

        let textoLimpio = textoGemini
            .replace(regexBotones, '')
            .trim()
            .replace(/\*\*(.*?)\*\*/g, '<strong style="color:#fff;">$1</strong>')
            .replace(/\n/g, '<br>');

        let badgeFecha = fechaAnalisis
            ? `<span style="font-size: 0.72rem; color: #888; font-weight: normal;">🕒 ${fechaAnalisis}</span>`
            : '';

        return `
            <div style="margin-bottom: 8px; border-bottom: 1px solid #333; padding-bottom: 5px; display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                <b style="color: #ffb74d;">Diagnóstico Técnico PU-K:</b>
                ${badgeFecha}
            </div>
            ${textoLimpio}
            <div style="display: flex; flex-direction: column; gap: 5px; margin-top: 10px;">
                ${botonesHTML}
            </div>
        `;
    }

        actualizarContadorAnalizados() {
        const { equiposAFiltrar } = this.obtenerEquiposFiltradosActuales();
        const totalAnalizados = equiposAFiltrar.filter(u => u._diagnosticoRaw && !u._diagnosticoRaw.startsWith('Error')).length;
        const contador = document.getElementById('diag-count-resueltos');
        if (contador) contador.innerText = totalAnalizados;
         }

        renderizarTarjetas() {
        const contenedor = document.getElementById('contenedor-tarjetas-falla');
        if (!contenedor) return;

        const { equiposAFiltrar, clienteFiltro } = this.obtenerEquiposFiltradosActuales();

        const btnSeg = document.getElementById('btn-seguimiento-cliente');
        if (btnSeg) {
            const mostrarSeg = clienteFiltro !== 'TODOS' && this.puedeUsarSeguimiento();
            btnSeg.style.display = mostrarSeg ? 'flex' : 'none';
        }

        document.getElementById('diag-count-total').innerText = equiposAFiltrar.length;
        this.actualizarContadorAnalizados();

        if (equiposAFiltrar.length === 0) {
            if (this.equiposConFalla.length > 0) {
                contenedor.innerHTML = `<div style="grid-column: 1/-1; padding: 40px; text-align: center; color: #888; background: #1a1a1a; border-radius: 8px;">No hay equipos caídos que coincidan con la búsqueda o cliente seleccionado.</div>`;
            } else {
                contenedor.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; padding: 50px; background: rgba(0, 230, 118, 0.05); border: 1px dashed #00e676; border-radius: 8px;">
                    <span style="font-size: 3rem;">🎉</span>
                    <h3 style="color: #00e676; margin: 10px 0;">¡Todos los equipos están en línea!</h3>
                    <p style="color: #aaa; margin: 0;">No se detectaron fallas en el reporte actual de Mapon.</p>
                </div>`;
            }
            return;
        }

        contenedor.innerHTML = '';

        equiposAFiltrar.forEach((unidad) => {
            const indexOriginal = this.equiposConFalla.findIndex(u => u._idSerie === unidad._idSerie && u._economico === unidad._economico);

            let estadoUp = unidad._estado.toString().toUpperCase().trim();
            let datosTriaje = this.triaje[estadoUp] || { color: '#f44336', mensaje: 'Falla no catalogada. Se requiere análisis manual.' };

            let linea = 'Desconocida';
            if (window.appSoporte && window.appSoporte.equipos) {
                let eqMatch = window.appSoporte.equipos.find(e => {
                    return this.normalizarId(e.id) === this.normalizarId(unidad._idSerie);
                });
                if (eqMatch) linea = eqMatch.linea || 'Sin número';
            }

            unidad._lineaAsignada = linea;

            const idRespuestaIA = `ia-resp-${indexOriginal}`;
            const idBtnIA = `ia-btn-${indexOriginal}`;
            const tieneGuardado = Boolean(unidad._diagnosticoRaw && !unidad._diagnosticoRaw.startsWith('Error'));
            const htmlGuardado = tieneGuardado
                ? this.formatearRespuestaIAHTML(unidad._diagnosticoRaw, unidad._idSerie, unidad._fechaAnalisis)
                : '';

            const tarjeta = document.createElement('div');
            tarjeta.style.cssText = `background: #1a1a1a; border-radius: 8px; border: 1px solid #333; overflow: hidden; display: flex; flex-direction: column;`;
            const segUnit = this.seguimientosGuardados[this.normalizarId(unidad._idSerie)];
            const badgeSeg = (segUnit && segUnit.estatus)
                ? `<div style="margin-top: 6px; display: inline-block; background: rgba(66,165,245,0.15); color: #90caf9; border: 1px solid #42a5f5; padding: 2px 8px; border-radius: 10px; font-size: 0.72rem; font-weight: bold;">📋 ${segUnit.estatus}</div>`
                : '';
            tarjeta.innerHTML = `
                <div style="padding: 12px 15px; background: rgba(255, 255, 255, 0.02); border-bottom: 1px solid #333; display: flex; justify-content: space-between; align-items: center;">
                    <div style="font-weight: bold; color: #fff; font-size: 1.1rem;">${unidad._economico}</div>
                    <div style="background: ${datosTriaje.color}20; color: ${datosTriaje.color}; padding: 3px 8px; border-radius: 12px; font-size: 0.75rem; font-weight: bold; border: 1px solid ${datosTriaje.color}50;">
                        ${unidad._estado}
                    </div>
                </div>
                
                <div style="padding: 15px; font-size: 0.85rem; color: #aaa; flex: 1;">
                    <div style="margin-bottom: 5px;"><strong style="color: #ddd;">Compañía:</strong> ${unidad._compania}</div>
                    <div style="margin-bottom: 5px;"><strong style="color: #ddd;">Equipo:</strong> ${unidad._marca} ${unidad._modelo}</div>
                    <div style="margin-bottom: 5px;"><strong style="color: #ddd;">ID/Serie:</strong> ${unidad._idSerie}</div>
                    <div style="margin-bottom: 10px;"><strong style="color: #ddd;">Último Reporte:</strong> ${unidad._ultimoReporte}</div>
                    <div style="margin-bottom: 15px;"><strong style="color: #ddd;">Línea SMS:</strong> ${linea}</div>
                    ${badgeSeg}
                    
                    <div style="background: rgba(255,255,255,0.05); padding: 10px; border-radius: 6px; border-left: 3px solid ${datosTriaje.color}; font-size: 0.8rem; line-height: 1.4;">
                        <strong style="color: ${datosTriaje.color};">Pre-Diagnóstico:</strong><br>
                        ${datosTriaje.mensaje}
                    </div>
                    
                    <div id="${idRespuestaIA}" style="display: ${tieneGuardado ? 'block' : 'none'}; margin-top: 15px; padding: 10px; background: #111; border: 1px dashed #ffb74d; border-radius: 6px; color: #e0e0e0; font-size: 0.85rem; line-height: 1.4;">${htmlGuardado}</div>
                </div>
                
                <div style="padding: 10px 12px; border-top: 1px solid #333; background: rgba(0,0,0,0.2); display: flex; gap: 8px;">
                    <button id="${idBtnIA}" onclick="window.appDiagnostico.analizarEquipoIndividual(${indexOriginal})" style="flex: 1; background: transparent; color: #ffb74d; border: 1px solid #ffb74d; padding: 8px 6px; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 0.78rem; transition: 0.2s;">
                        ${tieneGuardado ? '🔄 Actualizar IA' : '🧠 Análisis IA'}
                    </button>
                    <button onclick="window.appDiagnostico.abrirModalDiagnosticoCliente(${indexOriginal})" style="flex: 1; background: #1e3a5f; color: #90caf9; border: 1px solid #42a5f5; padding: 8px 6px; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 0.78rem; transition: 0.2s;">
                        👤 Diagnóstico Cliente
                    </button>
                </div>
            `;

            contenedor.appendChild(tarjeta);
        });
    }

    // ==========================================
    // MODAL: DIAGNÓSTICO FORMAL PARA CLIENTE
    // ==========================================
    abrirModalDiagnosticoCliente(index) {
        const unidad = this.equiposConFalla[index];
        if (!unidad) return;
        this._unidadModalActual = unidad;

        const modal = document.getElementById('modal-diag-cliente');
        const body = document.getElementById('modal-diag-cliente-body');
        if (!modal || !body) return;

        const textoCliente = unidad._diagnosticoCliente || this.obtenerDiagnosticoClientePorEstado(unidad._estado);

        this._ultimoTextoCopiable = [
            `REPORTE DE DIAGNÓSTICO - IDT TECNOLOGÍAS`,
            `Cliente: ${unidad._compania}`,
            `Unidad: ${unidad._economico} (${unidad._marca} ${unidad._modelo})`,
            `ID/Serie: ${unidad._idSerie}`,
            `Estatus en Plataforma: ${unidad._estado}`,
            `Último Reporte: ${unidad._ultimoReporte}`,
            ``,
            `Diagnóstico:`,
            textoCliente
        ].join('\n');

        body.innerHTML = `
            <div style="background: #111; border: 1px solid #333; border-radius: 6px; padding: 12px; margin-bottom: 14px; font-size: 0.85rem;">
                <div><strong style="color: #ffb74d;">Compañía:</strong> ${unidad._compania}</div>
                <div><strong style="color: #ffb74d;">Económico:</strong> ${unidad._economico} &nbsp;|&nbsp; <strong style="color: #ffb74d;">Equipo:</strong> ${unidad._marca} ${unidad._modelo}</div>
                <div><strong style="color: #ffb74d;">ID/Serie:</strong> ${unidad._idSerie}</div>
                <div><strong style="color: #ffb74d;">Estado Mapon:</strong> ${unidad._estado} &nbsp;|&nbsp; <strong style="color: #ffb74d;">Último Reporte:</strong> ${unidad._ultimoReporte}</div>
            </div>
            <div style="background: rgba(66, 165, 245, 0.08); border-left: 3px solid #42a5f5; padding: 12px 14px; border-radius: 6px; color: #f5f5f5;">
                <div style="font-weight: bold; color: #90caf9; margin-bottom: 6px;">Diagnóstico Formal:</div>
                ${textoCliente}
            </div>
        `;
        if (window.appLogin) {
            window.appLogin.registrarEventoAuditoria(
                'Diagnóstico',
                'VER_DIAGNOSTICO_CLIENTE',
                `ID: ${unidad._idSerie}`,
                `Consultó diagnóstico cliente de ${unidad._economico} (${unidad._compania} | Estado: ${unidad._estado})`
            );
        }
        modal.style.display = 'flex';
    }

    cerrarModalCliente() {
        const modal = document.getElementById('modal-diag-cliente');
        if (modal) modal.style.display = 'none';
    }

    async copiarDiagnosticoCliente() {
        if (!this._ultimoTextoCopiable) return;
        const btn = document.getElementById('btn-copiar-diag-cliente');
        try {
            await navigator.clipboard.writeText(this._ultimoTextoCopiable);
            if (window.appLogin && this._unidadModalActual) {
                const u = this._unidadModalActual;
                window.appLogin.registrarEventoAuditoria(
                    'Diagnóstico',
                    'COPIAR_DIAGNOSTICO_CLIENTE',
                    `ID: ${u._idSerie}`,
                    `Copió diagnóstico cliente de ${u._economico} (${u._compania} | Estado: ${u._estado})`
                );
            }
            if (btn) {
                btn.innerText = '✅ Copiado';
                setTimeout(() => { btn.innerText = '📋 Copiar para Cliente'; }, 2000);
            }
        } catch (e) {
            alert("No se pudo copiar automáticamente. Selecciona el texto manualmente.");
        }
    }

    // ==========================================
    // 3. ANÁLISIS INDIVIDUAL MANUAL CON IA
    // ==========================================
    async analizarEquipoIndividual(index, esAutomaticoEnCola = false) {
        const unidad = this.equiposConFalla[index];
        if (!unidad) return;

        const tieneGuardado = Boolean(unidad._diagnosticoRaw && !unidad._diagnosticoRaw.startsWith('Error'));

        if (tieneGuardado && !esAutomaticoEnCola) {
            const estadoActual = String(unidad._estado || '').trim().toUpperCase();
            const estadoAnterior = String(unidad._estadoGuardado || '').trim().toUpperCase();
            const estadoNoCambio = (estadoAnterior !== '' && estadoActual === estadoAnterior);

            const fechaMs = this.parsearFechaAnalisis(unidad._fechaAnalisis);
            const LIMITE_48H_MS = 48 * 60 * 60 * 1000;
            const menosDe48Horas = fechaMs !== null && (Date.now() - fechaMs) < LIMITE_48H_MS;

            if (menosDe48Horas && estadoNoCambio) {
                const confirmar = confirm("¿Está seguro de actualizar el diagnóstico? No se han detectado cambios desde el último estado del equipo.");
                if (!confirmar) return;
            }
        }

        const caja = document.getElementById(`ia-resp-${index}`);
        const btn = document.getElementById(`ia-btn-${index}`);
        if (!caja) return;

        if (btn) {
            btn.disabled = true;
            btn.innerText = '⏳ Analizando...';
        }

        caja.style.display = 'block';
        caja.innerHTML = '<span style="color: #64b5f6;">🐕 PU-K analizando manuales y guardando diagnóstico...</span>';

        const payload = {
            accion: 'diagnostico_puk',
            soloReglas: esAutomaticoEnCola,
            compania: unidad._compania,
            economico: unidad._economico,
            idSerie: unidad._idSerie,
            modelo: unidad._marca + ' ' + unidad._modelo,
            linea: unidad._lineaAsignada,
            estado: unidad._estado,
            ultimoReporte: unidad._ultimoReporte
        };

        try {
            const respuesta = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify(payload)
            });

            const dataJSON = await respuesta.json();
            if (!dataJSON.success) throw new Error(dataJSON.error || "Falla desconocida en el servidor");

            const textoGemini = dataJSON.respuesta;
            const fechaGuardado = dataJSON.fecha || new Date().toLocaleString('es-MX');
            const textoCliente = dataJSON.diagnosticoCliente || this.obtenerDiagnosticoClientePorEstado(unidad._estado);

            unidad._diagnosticoRaw = textoGemini;
            unidad._diagnosticoIA = textoGemini.replace(/\[BOTON:\s*[^\]]+\]/gi, '').trim();
            unidad._diagnosticoCliente = textoCliente;
            unidad._fechaAnalisis = fechaGuardado;
            unidad._estadoGuardado = unidad._estado;

            this.diagnosticosGuardados[this.normalizarId(unidad._idSerie)] = {
                idSerie: unidad._idSerie,
                economico: unidad._economico,
                compania: unidad._compania,
                estado: unidad._estado,
                diagnostico: textoGemini,
                diagnosticoCliente: textoCliente,
                fecha: fechaGuardado
            };

            caja.innerHTML = this.formatearRespuestaIAHTML(textoGemini, unidad._idSerie, fechaGuardado);
            if (window.appLogin && !esAutomaticoEnCola) {
                window.appLogin.registrarEventoAuditoria(
                    'Diagnóstico',
                    'ACTUALIZAR_DIAGNOSTICO_IA',
                    `ID: ${unidad._idSerie}`,
                    `Ejecutó análisis IA en ${unidad._economico} (${unidad._compania} | Estado: ${unidad._estado})`
                );
            }
            this.actualizarContadorAnalizados();

            if (btn) {
                btn.disabled = false;
                btn.innerText = '🔄 Actualizar IA';
            }

        } catch (error) {
            caja.innerHTML = `<span style="color: #f44336;">❌ Ocurrió un error al contactar a PU-K: ${error.message}</span>`;
            unidad._diagnosticoIA = "Error al analizar: " + error.message;
            if (btn) {
                btn.disabled = false;
                btn.innerText = tieneGuardado ? '🔄 Actualizar IA' : '🧠 Análisis IA';
            }
        }
    }

    // ==========================================
    // 4. ANÁLISIS EN COLA (1 SOLA PETICIÓN POR REGLAS LOCALES)
    // ==========================================
    async iniciarAnalisisEnCola() {
        if (this.analisisEnProgreso) return;

        const { equiposAFiltrar } = this.obtenerEquiposFiltradosActuales();
        const pendientes = equiposAFiltrar.filter(u => {
            const raw = String(u._diagnosticoRaw || '').trim();
            const sinDiagnostico = !raw || raw.startsWith('Error');
            const estadoCambio = Boolean(
                u._estadoGuardado &&
                String(u._estado || '').trim().toUpperCase() !== String(u._estadoGuardado || '').trim().toUpperCase()
            );
            return sinDiagnostico || estadoCambio;
        });

        const omitidos = equiposAFiltrar.length - pendientes.length;

        if (pendientes.length === 0) {
            alert(`Todas las unidades visibles (${omitidos}) ya tienen diagnóstico vigente sin cambios de estatus.`);
            return;
        }

        this.analisisEnProgreso = true;
        const btn = document.getElementById('btn-iniciar-analisis');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = `⏳ Procesando ${pendientes.length} pendientes...`;
            btn.style.background = '#64b5f6';
            btn.style.color = '#111';
        }

        try {
            const payload = {
                accion: 'diagnostico_masivo_reglas',
                equipos: pendientes.map(u => ({
                    idSerie: u._idSerie,
                    economico: u._economico,
                    compania: u._compania,
                    estado: u._estado
                }))
            };

            const respuesta = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify(payload)
            });

            const data = await respuesta.json();
            if (!data.success) throw new Error(data.error || "Error al procesar el lote.");

            Object.assign(this.diagnosticosGuardados, data.resultados || {});
            this.aplicarDiagnosticosGuardadosAEquipos();
            this.renderizarTarjetas();

            if (btn) {
                btn.innerHTML = `✅ ${data.procesados} guardados (${omitidos} omitidos)`;
                btn.style.background = '#4caf50';
            }
        } catch (error) {
            alert("❌ Error en análisis masivo: " + error.message);
            if (btn) {
                btn.innerHTML = '❌ Error al procesar';
                btn.style.background = '#e53935';
                btn.style.color = '#fff';
            }
        } finally {
            this.analisisEnProgreso = false;
            setTimeout(() => {
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = '▶ Iniciar Análisis Inteligente';
                    btn.style.background = '#ffb74d';
                    btn.style.color = '#111';
                }
            }, 3500);
        }
    }

    // ==========================================
    // 5. DESCARGA DE EXCEL (CON DIAGNÓSTICO FORMAL PARA CLIENTE)
    // ==========================================
    descargarExcelFiltrado() {
        const { equiposAFiltrar, clienteFiltro } = this.obtenerEquiposFiltradosActuales();

        if (equiposAFiltrar.length === 0) {
            alert("No hay unidades visibles para descargar con el filtro actual.");
            return;
        }

        try {
            const datosExcel = equiposAFiltrar.map(u => ({
                "Compañía": u._compania,
                "Económico": u._economico,
                "Marca/Modelo": u._marca + " " + u._modelo,
                "ID/Serie": u._idSerie,
                "Estado Plataforma": u._estado,
                "Último Reporte": u._ultimoReporte,
                "Fecha Análisis": u._fechaAnalisis || 'Al día',
                "Diagnóstico": u._diagnosticoCliente || this.obtenerDiagnosticoClientePorEstado(u._estado)
            }));

            const hoja = XLSX.utils.json_to_sheet(datosExcel);
            const libro = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(libro, hoja, "Diagnostico_Cliente");

            const nomCliente = clienteFiltro !== 'TODOS'
                ? clienteFiltro.replace(/[^a-z0-9]/gi, '_')
                : 'Todos_Los_Clientes';
            const fecha = new Date().toISOString().slice(0, 10);

            if (window.appLogin) {
                window.appLogin.registrarEventoAuditoria(
                    'Diagnóstico',
                    'EXPORTAR_EXCEL_DIAGNOSTICO',
                    clienteFiltro,
                    `Descargó Excel con ${datosExcel.length} unidad(es) (Filtro cliente: ${clienteFiltro})`
                );
            }

            XLSX.writeFile(libro, `Reporte_Diagnostico_${nomCliente}_${fecha}.xlsx`);
        } catch (e) {
            console.error("Error al exportar Excel:", e);
            alert("Hubo un error al generar el Excel: " + e.message);
        }
    }
    // ==========================================
    // 6. SEGUIMIENTO DE CLIENTES (TABLA + EVIDENCIA DRIVE)
    // ==========================================
    puedeUsarSeguimiento() {
        const u = window.appLogin?.obtenerUsuarioActual?.();
        if (!u) return false;
        const rol = String(u.rol || '').toUpperCase().trim();
        if (rol === 'SUPER_ADMIN' || rol === 'ADMIN') return true;
        return Array.isArray(u.permisos) && u.permisos.includes('seguimiento');
    }

    async cargarSeguimientosGuardados() {
        try {
            const resp = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ accion: 'obtener_seguimientos' })
            });
            const data = await resp.json();
            if (data.success && data.seguimientos) {
                this.seguimientosGuardados = data.seguimientos;
                if (this.equiposConFalla.length > 0) this.renderizarTarjetas();
            }
        } catch (e) {
            console.warn('No se pudieron cargar los seguimientos guardados:', e);
        }
    }

    abrirModalSeguimientoCliente() {
        if (!this.puedeUsarSeguimiento()) {
            alert('⛔ No tienes permiso para acceder a Seguimiento cliente.');
            return;
        }

        const { equiposAFiltrar, clienteFiltro } = this.obtenerEquiposFiltradosActuales();
        if (clienteFiltro === 'TODOS') {
            alert('⚠️ Selecciona primero un cliente específico.');
            return;
        }

        const existente = document.getElementById('modal-seguimiento-cliente');
        if (existente) existente.remove();

        this._unidadesSeguimientoModal = equiposAFiltrar;
        this._clienteSeguimientoModal = clienteFiltro;

        const usuario = window.appLogin?.obtenerUsuarioActual?.() || {};
        const agenteDefault = usuario.nombre || usuario.correo || '';
        const hoyISO = new Date().toISOString().slice(0, 10);

        const medios = ['', 'WhatsApp', 'Llamada', 'Correo', 'Presencial', 'Otro'];
        const estatusLista = ['', 'Pendiente', 'Contactado', 'Sin respuesta', 'Unidad sin uso / En taller', 'Cita programada', 'En monitoreo', 'Resuelto'];

        const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

        const filasHTML = equiposAFiltrar.map((u, idx) => {
            const clave = this.normalizarId(u._idSerie);
            const seg = this.seguimientosGuardados[clave] || {};
            const diagTexto = u._diagnosticoCliente || this.obtenerDiagnosticoClientePorEstado(u._estado);

            const agenteVal = seg.agenteTecnico || agenteDefault;
            const fechaSegVal = seg.fechaSeguimiento || hoyISO;
            const medioVal = seg.medioSeguimiento || '';
            const estatusVal = seg.estatus || '';
            const fechaRespVal = seg.fechaRespuesta || '';
            const comentariosVal = seg.comentariosCliente || '';
            const fotoVal = seg.fotoEvidencia || '';

            const opMedios = medios.map(m => `<option value="${esc(m)}" ${m === medioVal ? 'selected' : ''}>${m || '-- Elegir --'}</option>`).join('');
            const opEstatus = estatusLista.map(e => `<option value="${esc(e)}" ${e === estatusVal ? 'selected' : ''}>${e || '-- Elegir --'}</option>`).join('');

            return `
                <tr id="seg-fila-${idx}" style="border-bottom: 1px solid #2b2b2b; vertical-align: top;">
                    <td style="padding: 8px; color: #bbb; font-size: 0.78rem; min-width: 120px;">${esc(u._compania)}</td>
                    <td style="padding: 8px; color: #ffb74d; font-weight: bold; font-size: 0.82rem; min-width: 100px;">${esc(u._economico)}</td>
                    <td style="padding: 8px; color: #ddd; font-size: 0.78rem; min-width: 110px;">${esc(u._marca)} ${esc(u._modelo)}</td>
                    <td style="padding: 8px; color: #90caf9; font-family: monospace; font-size: 0.78rem;">${esc(u._idSerie)}</td>
                    <td style="padding: 8px; color: #ff8a80; font-weight: bold; font-size: 0.75rem;">${esc(u._estado)}</td>
                    <td style="padding: 8px; color: #aaa; font-size: 0.75rem; min-width: 110px;">${esc(u._ultimoReporte)}</td>
                    <td style="padding: 8px; color: #aaa; font-size: 0.75rem; min-width: 95px;">${esc(u._fechaAnalisis || 'Al día')}</td>
                    <td style="padding: 8px; color: #ccc; font-size: 0.75rem; min-width: 210px; max-width: 250px; line-height: 1.35;">${esc(diagTexto)}</td>

                    <td style="padding: 6px; min-width: 130px;">
                        <input type="text" id="seg-agente-${idx}" value="${esc(agenteVal)}" style="width: 100%; padding: 6px; background: #111; border: 1px solid #444; color: #fff; border-radius: 5px; font-size: 0.78rem; box-sizing: border-box;">
                    </td>
                    <td style="padding: 6px; min-width: 125px;">
                        <input type="date" id="seg-fechaseg-${idx}" value="${esc(fechaSegVal)}" style="width: 100%; padding: 6px; background: #111; border: 1px solid #444; color: #fff; border-radius: 5px; font-size: 0.76rem; box-sizing: border-box;">
                    </td>
                    <td style="padding: 6px; min-width: 120px;">
                        <select id="seg-medio-${idx}" style="width: 100%; padding: 6px; background: #111; border: 1px solid #444; color: #fff; border-radius: 5px; font-size: 0.78rem;">${opMedios}</select>
                    </td>
                    <td style="padding: 6px; min-width: 155px;">
                        <select id="seg-estatus-${idx}" style="width: 100%; padding: 6px; background: #111; border: 1px solid #444; color: #fff; border-radius: 5px; font-size: 0.78rem;">${opEstatus}</select>
                    </td>
                    <td style="padding: 6px; min-width: 125px;">
                        <input type="date" id="seg-fecharesp-${idx}" value="${esc(fechaRespVal)}" style="width: 100%; padding: 6px; background: #111; border: 1px solid #444; color: #fff; border-radius: 5px; font-size: 0.76rem; box-sizing: border-box;">
                    </td>
                    <td style="padding: 6px; min-width: 210px;">
                        <textarea id="seg-comentarios-${idx}" rows="2" placeholder="Comentarios del cliente..." style="width: 100%; padding: 6px; background: #111; border: 1px solid #444; color: #fff; border-radius: 5px; font-size: 0.78rem; resize: vertical; box-sizing: border-box;">${esc(comentariosVal)}</textarea>
                    </td>
                    <td style="padding: 6px; min-width: 135px; text-align: center;">
                        <input type="hidden" id="seg-foto-url-${idx}" value="${esc(fotoVal)}">
                        <input type="file" id="seg-foto-file-${idx}" accept="image/*" style="display: none;" onchange="window.appDiagnostico.subirFotoEvidenciaSeguimiento(${idx}, this)">
                        <button type="button" id="btn-seg-foto-${idx}" onclick="document.getElementById('seg-foto-file-${idx}').click()"
                            style="background: #2a2a2a; color: #ffb74d; border: 1px solid #ffb74d; padding: 5px 8px; border-radius: 5px; cursor: pointer; font-size: 0.74rem; font-weight: bold; width: 100%;">
                            📷 ${fotoVal ? 'Cambiar foto' : 'Subir foto'}
                        </button>
                        <div id="seg-foto-link-${idx}" style="margin-top: 5px; font-size: 0.74rem;">
                            ${fotoVal ? `<a href="${esc(fotoVal)}" target="_blank" style="color: #00e676; text-decoration: none; font-weight: bold;">🖼️ Ver evidencia</a>` : '<span style="color:#666;">Sin foto</span>'}
                        </div>
                    </td>
                    <td style="padding: 6px; text-align: center;">
                        <button type="button" id="btn-seg-guardar-${idx}" onclick="window.appDiagnostico.guardarSeguimientoFila(${idx})"
                            style="background: #00c853; color: #000; border: none; padding: 7px 10px; border-radius: 5px; cursor: pointer; font-weight: bold; font-size: 0.76rem;">
                            💾
                        </button>
                    </td>
                </tr>
            `;
        }).join('');

        const modalHTML = `
            <div id="modal-seguimiento-cliente" style="position: fixed; inset: 0; background: rgba(0,0,0,0.88); z-index: 9998; display: flex; justify-content: center; align-items: center; padding: 14px;">
                <div style="background: #141414; border: 1px solid #42a5f5; border-radius: 12px; width: 98%; max-width: 1600px; height: 92vh; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 15px 50px rgba(0,0,0,0.85);">
                    <div style="padding: 14px 20px; background: #1c1c1c; border-bottom: 1px solid #333; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
                        <div>
                            <h2 style="margin: 0; color: #90caf9; font-size: 1.2rem;">📋 Seguimiento Cliente: <span style="color: #ffb74d;">${esc(clienteFiltro)}</span></h2>
                            <small style="color: #888;">${equiposAFiltrar.length} unidad(es) en Diagnóstico en Vivo • El historial se conserva 7 días después de recuperarse.</small>
                        </div>
                        <div style="display: flex; gap: 10px; align-items: center;">
                            <button type="button" id="btn-seg-guardar-todo" onclick="window.appDiagnostico.guardarTodosSeguimientos()"
                                style="background: #00c853; color: #000; border: none; border-radius: 7px; padding: 9px 15px; cursor: pointer; font-weight: bold; font-size: 0.85rem;">
                                💾 Guardar todo
                            </button>
                            <button type="button" onclick="document.getElementById('modal-seguimiento-cliente').remove()"
                                style="background: #2b2b2b; color: #fff; border: 1px solid #444; border-radius: 7px; padding: 9px 14px; cursor: pointer; font-weight: bold;">
                                ✖ Cerrar
                            </button>
                        </div>
                    </div>

                    <div style="flex: 1; overflow: auto; padding: 10px;">
                        <table style="width: 100%; border-collapse: collapse; text-align: left;">
                            <thead style="position: sticky; top: 0; background: #222; z-index: 5;">
                                <tr style="color: #ffb74d; font-size: 0.74rem; text-transform: uppercase; border-bottom: 2px solid #333;">
                                    <th style="padding: 9px 8px;">Compañía</th>
                                    <th style="padding: 9px 8px;">Económico</th>
                                    <th style="padding: 9px 8px;">Marca/Modelo</th>
                                    <th style="padding: 9px 8px;">ID/Serie</th>
                                    <th style="padding: 9px 8px;">Estado Plat.</th>
                                    <th style="padding: 9px 8px;">Últ. Reporte</th>
                                    <th style="padding: 9px 8px;">Fecha Anál.</th>
                                    <th style="padding: 9px 8px;">Diagnóstico</th>
                                    <th style="padding: 9px 8px; color: #90caf9;">Agente Técnico</th>
                                    <th style="padding: 9px 8px; color: #90caf9;">Fecha Seg.</th>
                                    <th style="padding: 9px 8px; color: #90caf9;">Medio Seg.</th>
                                    <th style="padding: 9px 8px; color: #90caf9;">Estatus</th>
                                    <th style="padding: 9px 8px; color: #90caf9;">Fecha Resp.</th>
                                    <th style="padding: 9px 8px; color: #90caf9;">Comentarios Cliente</th>
                                    <th style="padding: 9px 8px; color: #90caf9;">Foto Evidencia</th>
                                    <th style="padding: 9px 8px; text-align: center;">Guardar</th>
                                </tr>
                            </thead>
                            <tbody>${filasHTML}</tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHTML);
    }

    construirRegistroSeguimiento(idx) {
        const u = this._unidadesSeguimientoModal?.[idx];
        if (!u) return null;
        return {
            compania: u._compania,
            economico: u._economico,
            marcaModelo: `${u._marca} ${u._modelo}`.trim(),
            idSerie: u._idSerie,
            estadoPlataforma: u._estado,
            ultimoReporte: u._ultimoReporte,
            fechaAnalisis: u._fechaAnalisis || 'Al día',
            diagnostico: u._diagnosticoCliente || this.obtenerDiagnosticoClientePorEstado(u._estado),
            agenteTecnico: document.getElementById(`seg-agente-${idx}`)?.value.trim() || '',
            fechaSeguimiento: document.getElementById(`seg-fechaseg-${idx}`)?.value || '',
            medioSeguimiento: document.getElementById(`seg-medio-${idx}`)?.value || '',
            estatus: document.getElementById(`seg-estatus-${idx}`)?.value || '',
            fechaRespuesta: document.getElementById(`seg-fecharesp-${idx}`)?.value || '',
            comentariosCliente: document.getElementById(`seg-comentarios-${idx}`)?.value.trim() || '',
            fotoEvidencia: document.getElementById(`seg-foto-url-${idx}`)?.value.trim() || ''
        };
    }

    async guardarSeguimientoFila(idx, silencioso = false) {
        const registro = this.construirRegistroSeguimiento(idx);
        if (!registro) return;

        const btn = document.getElementById(`btn-seg-guardar-${idx}`);
        if (btn) { btn.innerText = '⏳'; btn.disabled = true; }

        const usuario = window.appLogin?.obtenerUsuarioActual?.() || {};
        try {
            const resp = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: 'guardar_seguimiento_diagnostico',
                    cliente: this._clienteSeguimientoModal,
                    registros: [registro],
                    usuarioCorreo: usuario.correo || '',
                    usuarioNombre: usuario.nombre || ''
                })
            });
            const data = await resp.json();
            if (!data.success) throw new Error(data.error || 'Error guardando seguimiento');

            this.seguimientosGuardados[this.normalizarId(registro.idSerie)] = registro;
            this.renderizarTarjetas();

            if (btn) {
                btn.innerText = '✅';
                setTimeout(() => { btn.innerText = '💾'; btn.disabled = false; }, 1500);
            }
        } catch (e) {
            if (!silencioso) alert('❌ ' + e.message);
            if (btn) { btn.innerText = '💾'; btn.disabled = false; }
        }
    }

    async guardarTodosSeguimientos() {
        const lista = (this._unidadesSeguimientoModal || [])
            .map((_, idx) => this.construirRegistroSeguimiento(idx))
            .filter(Boolean);
        if (lista.length === 0) return;

        const btn = document.getElementById('btn-seg-guardar-todo');
        if (btn) { btn.innerText = '⏳ Guardando...'; btn.disabled = true; }

        const usuario = window.appLogin?.obtenerUsuarioActual?.() || {};
        try {
            const resp = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: 'guardar_seguimiento_diagnostico',
                    cliente: this._clienteSeguimientoModal,
                    registros: lista,
                    usuarioCorreo: usuario.correo || '',
                    usuarioNombre: usuario.nombre || ''
                })
            });
            const data = await resp.json();
            if (!data.success) throw new Error(data.error || 'Error guardando lote');

            lista.forEach(reg => {
                this.seguimientosGuardados[this.normalizarId(reg.idSerie)] = reg;
            });
            this.renderizarTarjetas();
            alert('✅ ' + data.mensaje);
        } catch (e) {
            alert('❌ ' + e.message);
        } finally {
            if (btn) { btn.innerText = '💾 Guardar todo'; btn.disabled = false; }
        }
    }

    comprimirImagenBase64(archivo, maxLado = 1280, calidad = 0.8) {
        return new Promise((resolve, reject) => {
            const lector = new FileReader();
            lector.onload = (ev) => {
                const img = new Image();
                img.onload = () => {
                    let { width, height } = img;
                    if (width > maxLado || height > maxLado) {
                        const escala = maxLado / Math.max(width, height);
                        width = Math.round(width * escala);
                        height = Math.round(height * escala);
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    canvas.getContext('2d').drawImage(img, 0, 0, width, height);
                    const dataUrl = canvas.toDataURL('image/jpeg', calidad);
                    resolve({ base64: dataUrl.split(',')[1], mimeType: 'image/jpeg' });
                };
                img.onerror = reject;
                img.src = ev.target.result;
            };
            lector.onerror = reject;
            lector.readAsDataURL(archivo);
        });
    }

    async subirFotoEvidenciaSeguimiento(idx, inputFile) {
        const archivo = inputFile?.files?.[0];
        if (!archivo) return;

        const u = this._unidadesSeguimientoModal?.[idx];
        if (!u) return;

        const btn = document.getElementById(`btn-seg-foto-${idx}`);
        const linkDiv = document.getElementById(`seg-foto-link-${idx}`);
        if (btn) { btn.innerText = '⏳ Subiendo...'; btn.disabled = true; }

        const usuario = window.appLogin?.obtenerUsuarioActual?.() || {};
        try {
            const { base64, mimeType } = await this.comprimirImagenBase64(archivo);
            const resp = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: 'subir_foto_seguimiento',
                    base64,
                    mimeType,
                    idSerie: u._idSerie,
                    economico: u._economico,
                    compania: u._compania,
                    usuarioCorreo: usuario.correo || '',
                    usuarioNombre: usuario.nombre || ''
                })
            });
            const data = await resp.json();
            if (!data.success) throw new Error(data.error || 'Error subiendo foto');

            const inputUrl = document.getElementById(`seg-foto-url-${idx}`);
            if (inputUrl) inputUrl.value = data.url;
            if (linkDiv) {
                linkDiv.innerHTML = `<a href="${data.url}" target="_blank" style="color: #00e676; text-decoration: none; font-weight: bold;">🖼️ Ver evidencia</a>`;
            }
            if (btn) { btn.innerText = '📷 Cambiar foto'; btn.disabled = false; }

            // Guardar automáticamente la fila con el link nuevo
            await this.guardarSeguimientoFila(idx, true);
        } catch (e) {
            alert('❌ Error al subir foto: ' + e.message);
            if (btn) { btn.innerText = '📷 Subir foto'; btn.disabled = false; }
        } finally {
            inputFile.value = '';
        }
    }
}
