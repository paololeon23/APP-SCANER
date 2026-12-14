'use strict';

/**
 * Especificaciones de llenado según PDFs oficiales QB-GH-FOR-014…019.
 * marks: Sí / No / N/A (igual Extintores). En PDF oficial → C / NC / NA.
 */
window.FORMATOS_SPEC = {
  '014': {
    code: 'QB-GH-FOR-014',
    title: 'Duchas de emergencia',
    pdfTitle: 'REGISTRO DE INSPECCIÓN DE DUCHAS DE EMERGENCIA',
    version: '01',
    orientation: 'landscape',
    maxRows: 40,
    marks: ['Sí', 'No', 'N/A'],
    markLabels: { 'Sí': 'Sí', 'No': 'No', 'N/A': 'N/A' },
    meta: [
      { id: 'nombres', label: 'Nombres y apellidos', type: 'text' },
      { id: 'fecha', label: 'Fecha', type: 'date' },
      { id: 'fundo', label: 'Fundo', type: 'text', default: 'QBERRIES' },
      { id: 'accion', label: 'Acción correctiva', type: 'textarea' }
    ],
    rowFields: [
      { id: 'area', label: 'Área / Zona', type: 'text', col: true },
      { id: 'detalle', label: 'Ubicación', type: 'text', col: true }
    ],
    checks: [
      { id: 'facilAcceso', label: 'Fácil acceso' },
      { id: 'flujoAgua', label: 'Flujo continuo de agua' },
      { id: 'oxido', label: 'Presencia de óxido', defaultMark: 'N/A' },
      { id: 'llave', label: 'Llave de accionamiento' },
      { id: 'muroBarrera', label: 'Muro barrera' },
      { id: 'senaletica', label: 'Señalética' }
    ],
    obs: true,
    note: 'Se recomienda que todos los componentes del sistema de regadera se encuentren en óptimas condiciones físicas y de funcionamiento.'
  },

  '015': {
    code: 'QB-GH-FOR-015',
    title: 'Lavaojos portátil',
    pdfTitle: 'REGISTRO DE INSPECCIÓN DE LAVAOJOS PORTÁTIL DE EMERGENCIA',
    version: '01',
    orientation: 'landscape',
    maxRows: 40,
    marks: ['Sí', 'No', 'N/A'],
    markLabels: { 'Sí': 'Sí', 'No': 'No', 'N/A': 'N/A' },
    meta: [
      { id: 'nombres', label: 'Nombres y apellidos', type: 'text' },
      { id: 'fecha', label: 'Fecha', type: 'date' },
      { id: 'fundo', label: 'Fundo', type: 'text', default: 'QBERRIES' },
      { id: 'accion', label: 'Acción correctiva', type: 'textarea' }
    ],
    rowFields: [
      { id: 'area', label: 'Área / Zona', type: 'text', col: true },
      { id: 'detalle', label: 'Ubicación', type: 'text', col: true }
    ],
    checks: [
      { id: 'tanque', label: 'Tanque contenedor' },
      { id: 'tapa', label: 'Tapa de cierre' },
      { id: 'limInterna', label: 'Limpieza interna' },
      { id: 'limExterna', label: 'Limpieza externa' },
      { id: 'agua', label: 'Agua o solución' },
      { id: 'boquillas', label: 'Boquillas de lavado' },
      { id: 'activacion', label: 'Sistema de activación' },
      { id: 'estructura', label: 'Estructura de soporte' },
      { id: 'etiqueta', label: 'Etiqueta de instrucciones' }
    ],
    obs: true,
    note: 'Tanque limpio sin grietas ni fugas; tapa hermética; solución clara; boquillas sin obstrucción; etiqueta legible.'
  },

  '016': {
    code: 'QB-GH-FOR-016',
    title: 'Kit antiderrame',
    pdfTitle: 'REGISTRO DE INSPECCIÓN DE KIT ANTIDERRAME',
    version: '01',
    orientation: 'landscape',
    maxRows: 30,
    marks: ['Sí', 'No', 'N/A'],
    markLabels: { 'Sí': 'Sí', 'No': 'No', 'N/A': 'N/A' },
    meta: [
      { id: 'nombres', label: 'Nombres y apellidos', type: 'text' },
      { id: 'fecha', label: 'Fecha', type: 'date' },
      { id: 'fundo', label: 'Fundo', type: 'text', default: 'QBERRIES' },
      { id: 'accion', label: 'Acción correctiva', type: 'textarea' }
    ],
    rowFields: [
      { id: 'area', label: 'Área / Zona', type: 'text', col: true },
      { id: 'detalle', label: 'Ubicación', type: 'text', col: true }
    ],
    checks: [
      { id: 'limpieza', label: 'Estado de limpieza' },
      { id: 'ordenado', label: 'Ordenado' },
      { id: 'facilAcceso', label: 'Fácil acceso' },
      { id: 'rotulado', label: 'Rotulado' },
      { id: 'palana', label: 'Palana' },
      { id: 'bolsaRoja', label: 'Bolsa roja' },
      { id: 'contenedor', label: 'Contenedor rojo c/ tapa' },
      { id: 'recogedor', label: 'Recogedor' },
      { id: 'escoba', label: 'Escoba' },
      { id: 'arenaHumeda', label: 'Arena húmeda' },
      { id: 'arenaSeca', label: 'Arena seca' },
      { id: 'estadoGeneral', label: 'Estado general' }
    ],
    obs: true,
    note: 'Mantener acceso libre, limpio, ordenado y señalizado. Verificar componentes sin óxido ni daños.'
  },

  '017': {
    code: 'QB-GH-FOR-017',
    title: 'Equipos de salvataje',
    pdfTitle: 'REGISTRO DE INSPECCIÓN DE EQUIPOS DE SALVATAJE',
    version: '01',
    orientation: 'landscape',
    maxRows: 40,
    marks: ['Sí', 'No', 'N/A'],
    markLabels: { 'Sí': 'Sí', 'No': 'No', 'N/A': 'N/A' },
    meta: [
      { id: 'nombres', label: 'Nombres y apellidos', type: 'text' },
      { id: 'fecha', label: 'Fecha', type: 'date' },
      { id: 'fundo', label: 'Fundo', type: 'text', default: 'QBERRIES' },
      { id: 'accion', label: 'Acción correctiva', type: 'textarea' }
    ],
    rowFields: [
      { id: 'area', label: 'Área / Zona', type: 'text', col: true },
      { id: 'detalle', label: 'Ubicación / equipo', type: 'text', col: true }
    ],
    checks: [
      { id: 'limpieza', label: 'Estado de limpieza' },
      { id: 'ordenado', label: 'Ordenado' },
      { id: 'facilAcceso', label: 'Fácil acceso' },
      { id: 'senalizado', label: 'Señalizado' },
      { id: 'materialFlotante', label: 'Material flotante', group: 'Chaleco' },
      { id: 'costuras', label: 'Costuras limpio', group: 'Chaleco' },
      { id: 'correas', label: 'Correas de ajuste', group: 'Chaleco' },
      { id: 'cintaChaleco', label: 'Cinta reflectiva', group: 'Chaleco' },
      { id: 'soga', label: 'Soga de agarre', group: 'Aro' },
      { id: 'estructura', label: 'Estructura', group: 'Aro' },
      { id: 'cintaAro', label: 'Cinta reflectiva', group: 'Aro' },
      { id: 'sinDesgaste', label: 'Sin desgaste', group: 'Cuerda' },
      { id: 'sinCortes', label: 'Sin cortes', group: 'Cuerda' },
      { id: 'estadoGeneral', label: 'Estado general' }
    ],
    obs: true,
    note: 'Verificar acceso, señalización, costuras, material flotante y cinta reflectiva.'
  },

  '018': {
    code: 'QB-GH-FOR-018',
    title: 'Luces de emergencia',
    pdfTitle: 'REGISTRO DE INSPECCIÓN DE LUCES DE EMERGENCIA',
    version: '01',
    orientation: 'landscape',
    maxRows: 60,
    marks: ['Sí', 'No', 'N/A'],
    markLabels: { 'Sí': 'Sí', 'No': 'No', 'N/A': 'N/A' },
    meta: [
      { id: 'nombres', label: 'Nombres y apellidos', type: 'text' },
      { id: 'fecha', label: 'Fecha', type: 'date' },
      { id: 'fundo', label: 'Fundo', type: 'text', default: 'QBERRIES' },
      { id: 'accion', label: 'Acción correctiva', type: 'textarea' }
    ],
    rowFields: [
      { id: 'area', label: 'Área / Zona', type: 'text', col: true },
      { id: 'detalle', label: 'Ubicación', type: 'text', col: true }
    ],
    checks: [
      { id: 'switchOn', label: 'Switch en "ON"' },
      { id: 'luminarias', label: 'Luminarias' },
      { id: 'iluminacion', label: 'Buena iluminación' },
      { id: 'enchufado', label: 'Enchufado' },
      { id: 'bateria', label: 'Nivel de batería y carga' },
      { id: 'estructura', label: 'Estructura de soporte' },
      { id: 'senaletica', label: 'Señalética' },
      { id: 'test', label: 'Interruptor de prueba' }
    ],
    obs: true,
    note: 'Luminarias sin daño; indicadores LOW/HIGH; cable 220 VAC; interruptor TEST operativo.'
  },

  '019': {
    code: 'QB-GH-FOR-019',
    title: 'Detección de humo y panel',
    pdfTitle: 'REGISTRO DE INSPECCIÓN DEL SISTEMA DE DETECCIÓN DE HUMO Y CACI',
    version: '01',
    orientation: 'portrait',
    type: 'checklist',
    marks: ['Sí', 'No', 'N/A'],
    markLabels: { 'Sí': 'Sí', 'No': 'No', 'N/A': 'N/A' },
    meta: [
      { id: 'area', label: 'Área a inspeccionar', type: 'select', options: ['Área Filtrado', 'Módulo de Oficinas', 'Módulo de Almacén'] },
      { id: 'fundo', label: 'Fundo', type: 'text', default: 'QBERRIES' },
      { id: 'nombres', label: 'Apellidos y nombres', type: 'text' },
      { id: 'cargo', label: 'Cargo', type: 'text', default: 'ASISTENTE SSOMA' },
      { id: 'fecha', label: 'Fecha de ejecución', type: 'date' },
      { id: 'accion', label: 'Acción correctiva', type: 'textarea' }
    ],
    sections: [
      {
        id: 'A',
        title: 'A) PANEL CENTRAL DE ALARMA CONTRA INCENDIO',
        items: [
          '¿Se encuentra limpio y sin objetos extraños que obstaculicen su visión?',
          '¿Se encuentra sujeto a su base soporte anclado a la pared?',
          '¿La carcaza del panel presenta rajaduras?',
          '¿Las luces o puntos amarillos en la pantalla del panel, se muestran encendidos?',
          '¿El panel se encuentra limpio y sin objetos extraños que obstaculicen su visión?',
          '¿Los botones del panel, estan en buenas condiciones?'
        ]
      },
      {
        id: 'B',
        title: 'B) DETECTOR DE HÚMO',
        items: [
          '¿Se encuentra sujeto a su base soporte anclado al techo?',
          '¿El detector de humo tiene una luz encendida de modo continuo?',
          '¿Se encuentra limpia y sin objetos extraños que obstaculicen su visión?',
          '¿Presenta rajaduras o deterioro?'
        ]
      },
      {
        id: 'C',
        title: 'C) SIRENA Y LUZ ESTROBOSCÓPICA',
        items: [
          '¿La sirena emite sonido al momento de la prueba?',
          '¿La luz estroboscópica funciona correctamente durante la prueba?'
        ]
      },
      {
        id: 'D',
        title: 'D) PULSADOR MANUAL',
        items: [
          '¿El pulsador se encuentra sujeto a su base soporte anclado a la pared?',
          '¿El pulsador se encuentra limpio y sin objetos extraños que obstaculicen su visión?',
          '¿El pulsador presenta rajaduras o deterioro?'
        ]
      }
    ],
    note: 'Sí = Cumple (C) · No = No cumple (NC) · N/A = No aplica (NA)'
  }
};
