import { defineMessages } from "../../app/i18n/index.ts";

// The texts of the app on the phone: install it, and notifications.
export const phoneMessages = defineMessages({
  en: {
    rowAbout: "A message when an agent finishes",
    pushUnknown: "Agent Hub cannot tell whether they are on. Load this page again.",
    pushSteps: "See the steps",
    rowNever: "Not possible in this browser",
    rowInstall: "First add Agent Hub to the home screen",
    rowOff: "Off, on this device",
    rowOn: "On, on this device",
    installTitle: "Add Agent Hub to your home screen",
    installText: "It then opens like any app, with its own icon.",
    installed: "Agent Hub is installed on this device.",
    installButton: "Install Agent Hub",
    installOr: "Or follow these steps:",
    installFor: "Steps for",
    iphone: "iPhone",
    android: "Android",
    iphoneSafari: "Open this page in Safari. Other browsers may show other steps.",
    iphoneShare:
      "Tap the Share button, a square with an arrow up. It is at the bottom or the top of the screen.",
    iphoneAdd: "Scroll down if needed, tap Add to Home Screen, then Add.",
    androidChrome: "Open this page in Chrome.",
    androidMenu: "Tap the menu: three dots at the top right.",
    androidAdd: "Tap Add to Home screen, then Install.",
    openIcon: "Open Agent Hub from its new icon.",
    iphonePushNote:
      "To get notifications on iPhone, always open Agent Hub from its home screen icon. This needs iOS 16.4 or newer.",
    pushTitle: "Notifications",
    pushText:
      "Get a notice on this device when an agent finishes a chat. Your device then asks to allow notifications: tap Allow.",
    pushSwitch: "Notifications on this device",
    pushNeedsInstall:
      "On iPhone, first add Agent Hub to your home screen: the steps are in Other devices. Then open it from its icon and turn on the switch here.",
    pushUnsupported:
      "This browser cannot show notifications here. Try Chrome on Android or Safari on iPhone, with the address from Other devices.",
    pushBlocked:
      "Notifications are blocked. Open the settings of your phone or browser, find Agent Hub or the browser, allow notifications, then try again.",
    pushFailed: "Notifications could not be turned on. Check the connection and try again.",
    pushTest: "Send a test",
    pushTestTitle: "Agent Hub",
    pushTestBody: "Notifications work on this device.",
    pushTestSent: "A test notice is on its way.",
    pushTestFailed:
      "The test could not be sent. Check the internet. If it goes on, turn the notifications off and on.",
  },
  es: {
    rowAbout: "Avisos cuando un agente termina",
    pushUnknown: "Agent Hub no sabe si están activadas. Vuelve a cargar esta página.",
    pushSteps: "Ver los pasos",
    rowNever: "No disponibles en este navegador",
    rowInstall: "Antes añade Agent Hub a la pantalla de inicio",
    rowOff: "Desactivadas en este dispositivo",
    rowOn: "Activadas en este dispositivo",
    installTitle: "Añade Agent Hub a tu pantalla de inicio",
    installText: "Así se abrirá como cualquier app, con su propio icono.",
    installed: "Agent Hub está instalado en este dispositivo.",
    installButton: "Instalar Agent Hub",
    installOr: "O sigue estos pasos:",
    installFor: "Pasos para",
    iphone: "iPhone",
    android: "Android",
    iphoneSafari: "Abre esta página en Safari. En otros navegadores los pasos pueden cambiar.",
    iphoneShare:
      "Toca el botón Compartir, un cuadrado con una flecha hacia arriba. Está abajo o arriba en la pantalla.",
    iphoneAdd: "Baja si hace falta, toca Añadir a pantalla de inicio y después Añadir.",
    androidChrome: "Abre esta página en Chrome.",
    androidMenu: "Toca el menú: tres puntos arriba a la derecha.",
    androidAdd: "Toca Añadir a la pantalla de inicio y después Instalar.",
    openIcon: "Abre Agent Hub desde su nuevo icono.",
    iphonePushNote:
      "Para recibir notificaciones en iPhone, abre siempre Agent Hub desde su icono. Necesitas iOS 16.4 o más reciente.",
    pushTitle: "Notificaciones",
    pushText:
      "Recibe un aviso en este dispositivo cuando un agente termine un chat. Después el dispositivo pedirá permiso: toca Permitir.",
    pushSwitch: "Notificaciones en este dispositivo",
    pushNeedsInstall:
      "En iPhone, primero añade Agent Hub a tu pantalla de inicio: los pasos están en «Otros dispositivos». Después ábrelo desde su icono y activa el interruptor de aquí.",
    pushUnsupported:
      "Este navegador no puede mostrar notificaciones aquí. Prueba Chrome en Android o Safari en iPhone, con la dirección de «Otros dispositivos».",
    pushBlocked:
      "Las notificaciones están bloqueadas. Abre los ajustes del móvil o del navegador, busca Agent Hub o el navegador, permite las notificaciones y vuelve a intentarlo.",
    pushFailed: "No se han podido activar las notificaciones. Comprueba la conexión y vuelve a intentarlo.",
    pushTest: "Enviar una prueba",
    pushTestTitle: "Agent Hub",
    pushTestBody: "Las notificaciones funcionan en este dispositivo.",
    pushTestSent: "El aviso de prueba está en camino.",
    pushTestFailed:
      "No se ha podido enviar la prueba. Comprueba la conexión a internet. Si sigue igual, desactiva las notificaciones y vuelve a activarlas.",
  },
  ca: {
    rowAbout: "Avisos quan un agent acaba",
    pushUnknown: "Agent Hub no sap si estan activades. Torna a carregar aquesta pàgina.",
    pushSteps: "Mostra els passos",
    rowNever: "No disponibles en aquest navegador",
    rowInstall: "Abans afegeix Agent Hub a la pantalla d'inici",
    rowOff: "Desactivades en aquest dispositiu",
    rowOn: "Activades en aquest dispositiu",
    installTitle: "Afegeix Agent Hub a la pantalla d'inici",
    installText: "Després s'obre com qualsevol app, amb la seva pròpia icona.",
    installed: "Agent Hub està instal·lat en aquest dispositiu.",
    installButton: "Instal·la Agent Hub",
    installOr: "O segueix aquests passos:",
    installFor: "Passos per a",
    iphone: "iPhone",
    android: "Android",
    iphoneSafari: "Obre aquesta pàgina a Safari. En altres navegadors els passos poden canviar.",
    iphoneShare:
      "Toca el botó Comparteix, un quadrat amb una fletxa cap amunt. És a baix o a dalt de la pantalla.",
    iphoneAdd: "Desplaça't cap avall si cal, toca Afegeix a la pantalla d'inici i després Afegeix.",
    androidChrome: "Obre aquesta pàgina a Chrome.",
    androidMenu: "Toca el menú: tres punts a dalt a la dreta.",
    androidAdd: "Toca Afegeix a la pantalla d'inici i després Instal·la.",
    openIcon: "Obre Agent Hub des de la seva icona nova.",
    iphonePushNote:
      "Per rebre notificacions a l'iPhone, obre sempre Agent Hub des de la seva icona. Cal iOS 16.4 o més recent.",
    pushTitle: "Notificacions",
    pushText:
      "Rep un avís en aquest dispositiu quan un agent acabi un xat. Després el dispositiu demanarà permís: toca Permet.",
    pushSwitch: "Notificacions en aquest dispositiu",
    pushNeedsInstall:
      "A l'iPhone, primer afegeix Agent Hub a la pantalla d'inici: els passos són a Altres dispositius. Després obre'l des de la seva icona i activa l'interruptor d'aquí.",
    pushUnsupported:
      "Aquest navegador no pot mostrar notificacions aquí. Prova Chrome a l'Android o Safari a l'iPhone, amb l'adreça d'Altres dispositius.",
    pushBlocked:
      "Les notificacions estan bloquejades. Obre la configuració del mòbil o del navegador, busca Agent Hub o el navegador, permet les notificacions i torna-ho a provar.",
    pushFailed: "No s'han pogut activar les notificacions. Comprova la connexió i torna-ho a provar.",
    pushTest: "Envia una prova",
    pushTestTitle: "Agent Hub",
    pushTestBody: "Les notificacions funcionen en aquest dispositiu.",
    pushTestSent: "Ara t'arribarà un avís de prova.",
    pushTestFailed:
      "No s'ha pogut enviar la prova. Comprova la connexió a internet. Si continua igual, desactiva les notificacions i torna-les a activar.",
  },
});
