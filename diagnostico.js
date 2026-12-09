// js/diagnostico.js

class DiagnosticoEnVivo {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.urlAppsScript = "https://script.google.com/macros/s/AKfycbxua3f3WK8cOQVV8NGFHaRJ4D7omCK7CptzXtDprnTpooGY-fZxw7m5XoHQgQOAMa2V/exec";
        this.equiposConFalla = [];
        this.clientesUnicos = [];
        this.diagnosticosGuardados = {};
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
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 1px solid #333; padding-bottom: 15px; flex-wrap: wrap; gap
