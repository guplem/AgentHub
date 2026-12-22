import { defineMessages } from "../../app/i18n/index.ts";

// The choice of a safe place, in the setup and in the settings.
export const safeMessages = defineMessages({
  en: {
    question: "Where should your agents live?",
    text: "If this computer breaks, everything that is only here is lost. A folder that is also online is the best place for new agents.",
    cloud: "In {program}",
    cloudText: "{program} keeps this folder online.",
    other: "In another place",
    otherText: "Another disk, a network folder, or any folder that you choose.",
    pick: "Choose a folder",
    looking: "Looking at the folder",
    lookFailed: "The folder could not be read. Try again, or choose another one.",
    retry: "Try again",
    back: "Back",
    saveFailed: "That did not work. Try again.",

    askTitle: "Does a program keep “{name}” online?",
    askText:
      "Some programs send a folder to the internet, such as iCloud or Nextcloud. Then you see its files on your other devices too.",
    askYes: "Yes, it is online",
    askNo: "No, or I do not know",

    onlineTitle: "Keep your agents in “{name}”?",
    onlineText:
      "{program} keeps this folder online, so new agents there are safe. Agent Hub also keeps daily copies of them on this computer.",
    onlineStay: "The agents that you have now stay where they are, and Agent Hub copies them here.",
    keepHere: "Keep my agents here",
    onlyCopies: "Only keep copies here",

    diskTitle: "Keep copies on “{name}”?",
    diskText:
      "Your agents stay on this computer. Agent Hub copies each change there, and keeps daily copies too.",
    keepCopies: "Keep copies here",
    liveThere: "Keep new agents there",

    onlyTitle: "A disk alone does not keep them safe",
    onlyText:
      "It is then the only copy, unless you have another backup place. If “{name}” breaks or gets lost, you lose the agents that live there.",
    onlyCopiesInstead: "Keep copies there instead",
    onlyAnyway: "Keep new agents there anyway",

    sameTitle: "This folder is on the same disk",
    sameText:
      "A copy here helps when you delete something by mistake. If the disk breaks, the copy goes with it.",
    chooseOther: "Choose another place",
    sameAnyway: "Keep copies here anyway",

    onlineTitleNew: "Keep new agents in “{name}”?",
    keepHereNew: "Keep new agents here",
    chatsOnTheWay: "Some chats are still arriving. They show up by themselves.",
    foundOne: "There is an agent here already",
    foundMany: "There are {count} agents here already",
    foundTextOne: "It comes from another computer, or from before. You can use it here with its chats.",
    foundTextMany: "They come from another computer, or from before. You can use them here with their chats.",
    useOne: "Use it",
    useMany: "Use them",
    notNow: "Not now",
    copiesOne: "There is a backup of an agent here",
    copiesMany: "There is a backup of {count} agents here",
    copiesTextOne: "You can restore it now, or later in Settings.",
    copiesTextMany: "You can restore them now, one by one, or later in Settings.",
    restore: "Restore an agent",
    restoreDone: "Close the restore",

    homeTitle: "Where your agents live",
    homeOnline: "New agents go here. {program} keeps this folder online.",
    homeCopied: "New agents go here, and Agent Hub copies them to your backup places.",
    homeSameDisk:
      "New agents go here. Their copies are on the same disk, so they do not help if it breaks. Add a place on another disk or online.",
    homeHere: "New agents go here. The folder is only on this computer, so they need a backup place.",
    homeDisk: "New agents go here, on another disk. They need a backup place too.",
    change: "Change",
    changeText: "The agents that you have now stay where they are.",
  },
  es: {
    question: "¿Dónde quieres que vivan tus agentes?",
    text: "Si este ordenador se estropea, pierdes todo lo que solo está aquí. El mejor lugar para los agentes nuevos es una carpeta que también esté en internet.",
    cloud: "En {program}",
    cloudText: "{program} guarda esta carpeta en internet.",
    other: "En otro lugar",
    otherText: "Otro disco, una carpeta de red o cualquier carpeta que elijas.",
    pick: "Elegir una carpeta",
    looking: "Mirando la carpeta",
    lookFailed: "No se ha podido leer la carpeta. Vuelve a intentarlo o elige otra.",
    retry: "Volver a intentar",
    back: "Atrás",
    saveFailed: "No ha funcionado. Vuelve a intentarlo.",

    askTitle: "¿Algún programa guarda «{name}» en internet?",
    askText:
      "Hay programas que envían una carpeta a internet, como iCloud o Nextcloud. Entonces también ves sus archivos en tus otros dispositivos.",
    askYes: "Sí, está en internet",
    askNo: "No, o no lo sé",

    onlineTitle: "¿Guardar tus agentes en «{name}»?",
    onlineText:
      "{program} guarda esta carpeta en internet, así que los agentes nuevos estarán a salvo ahí. Agent Hub guarda además copias diarias en este ordenador.",
    onlineStay: "Los agentes que ya tienes se quedan donde están, y Agent Hub los copia aquí.",
    keepHere: "Guardar mis agentes aquí",
    onlyCopies: "Guardar aquí solo las copias",

    diskTitle: "¿Guardar copias en «{name}»?",
    diskText:
      "Tus agentes se quedan en este ordenador. Agent Hub copia ahí cada cambio y guarda también copias diarias.",
    keepCopies: "Guardar copias aquí",
    liveThere: "Guardar ahí los agentes nuevos",

    onlyTitle: "Un disco solo no los protege",
    onlyText:
      "Será la única copia, si no tienes otro lugar de copia. Si «{name}» se estropea o se pierde, pierdes los agentes que viven ahí.",
    onlyCopiesInstead: "Mejor guardar ahí solo copias",
    onlyAnyway: "Guardar ahí los agentes nuevos de todos modos",

    sameTitle: "Esta carpeta está en el mismo disco",
    sameText:
      "Una copia aquí te ayuda si borras algo por error. Si el disco se estropea, la copia se pierde con él.",
    chooseOther: "Elegir otro lugar",
    sameAnyway: "Guardar copias aquí de todos modos",

    onlineTitleNew: "¿Guardar los agentes nuevos en «{name}»?",
    keepHereNew: "Guardar aquí los agentes nuevos",
    chatsOnTheWay: "Algunos chats aún están llegando. Aparecerán solos.",
    foundOne: "Aquí ya hay un agente",
    foundMany: "Aquí ya hay {count} agentes",
    foundTextOne: "Viene de otro ordenador o de antes. Puedes usarlo aquí, con sus chats.",
    foundTextMany: "Vienen de otro ordenador o de antes. Puedes usarlos aquí, con sus chats.",
    useOne: "Usarlo",
    useMany: "Usarlos",
    notNow: "Ahora no",
    copiesOne: "Aquí hay una copia de seguridad de un agente",
    copiesMany: "Aquí hay una copia de seguridad de {count} agentes",
    copiesTextOne: "Puedes recuperarlo ahora o más tarde en Ajustes.",
    copiesTextMany: "Puedes recuperarlos ahora, uno a uno, o más tarde en Ajustes.",
    restore: "Recuperar un agente",
    restoreDone: "Cerrar la recuperación",

    homeTitle: "Dónde viven tus agentes",
    homeOnline: "Los agentes nuevos van aquí. {program} guarda esta carpeta en internet.",
    homeCopied: "Los agentes nuevos van aquí y Agent Hub los copia en tus lugares de copia.",
    homeSameDisk:
      "Los agentes nuevos van aquí. Sus copias están en el mismo disco, así que no sirven si se estropea. Añade un lugar en otro disco o en internet.",
    homeHere:
      "Los agentes nuevos van aquí. La carpeta solo está en este ordenador, así que necesitan un lugar de copia.",
    homeDisk: "Los agentes nuevos van aquí, en otro disco. También necesitan un lugar de copia.",
    change: "Cambiar",
    changeText: "Los agentes que ya tienes se quedan donde están.",
  },
  ca: {
    question: "On vols que visquin els teus agents?",
    text: "Si aquest ordinador s'espatlla, perds tot el que només és aquí. El millor lloc per als agents nous és una carpeta que també sigui a internet.",
    cloud: "A {program}",
    cloudText: "{program} desa aquesta carpeta a internet.",
    other: "En un altre lloc",
    otherText: "Un altre disc, una carpeta de xarxa o qualsevol carpeta que triïs.",
    pick: "Tria una carpeta",
    looking: "S'està mirant la carpeta",
    lookFailed: "No s'ha pogut llegir la carpeta. Torna-ho a provar o tria'n una altra.",
    retry: "Torna-ho a provar",
    back: "Enrere",
    saveFailed: "No ha funcionat. Torna-ho a provar.",

    askTitle: "Hi ha algun programa que desi «{name}» a internet?",
    askText:
      "Hi ha programes que envien una carpeta a internet, com iCloud o Nextcloud. Llavors també en veus els fitxers als teus altres dispositius.",
    askYes: "Sí, és a internet",
    askNo: "No, o no ho sé",

    onlineTitle: "Vols desar els teus agents a «{name}»?",
    onlineText:
      "{program} desa aquesta carpeta a internet, així que els agents nous hi estaran protegits. Agent Hub també en desa còpies diàries en aquest ordinador.",
    onlineStay: "Els agents que ja tens es queden on són, i Agent Hub els copia aquí.",
    keepHere: "Desa els meus agents aquí",
    onlyCopies: "Desa-hi només les còpies",

    diskTitle: "Vols desar còpies a «{name}»?",
    diskText:
      "Els teus agents es queden en aquest ordinador. Agent Hub hi copia cada canvi i també hi desa còpies diàries.",
    keepCopies: "Desa còpies aquí",
    liveThere: "Desa-hi els agents nous",

    onlyTitle: "Un disc sol no els protegeix",
    onlyText:
      "Serà l'única còpia, si no tens cap altre lloc de còpia. Si «{name}» s'espatlla o es perd, perds els agents que hi viuen.",
    onlyCopiesInstead: "Desa-hi només còpies",
    onlyAnyway: "Desa-hi els agents nous igualment",

    sameTitle: "Aquesta carpeta és al mateix disc",
    sameText:
      "Una còpia aquí t'ajuda si esborres alguna cosa per error. Si el disc s'espatlla, la còpia es perd amb ell.",
    chooseOther: "Tria un altre lloc",
    sameAnyway: "Desa còpies aquí igualment",

    onlineTitleNew: "Vols desar els agents nous a «{name}»?",
    keepHereNew: "Desa aquí els agents nous",
    chatsOnTheWay: "Alguns xats encara estan arribant. Sortiran sols.",
    foundOne: "Aquí ja hi ha un agent",
    foundMany: "Aquí ja hi ha {count} agents",
    foundTextOne: "Ve d'un altre ordinador o d'abans. El pots fer servir aquí, amb els seus xats.",
    foundTextMany: "Venen d'un altre ordinador o d'abans. Els pots fer servir aquí, amb els seus xats.",
    useOne: "Fes-lo servir",
    useMany: "Fes-los servir",
    notNow: "Ara no",
    copiesOne: "Aquí hi ha una còpia de seguretat d'un agent",
    copiesMany: "Aquí hi ha una còpia de seguretat de {count} agents",
    copiesTextOne: "El pots recuperar ara o més tard a Configuració.",
    copiesTextMany: "Els pots recuperar ara, un per un, o més tard a Configuració.",
    restore: "Recupera un agent",
    restoreDone: "Tanca la recuperació",

    homeTitle: "On viuen els teus agents",
    homeOnline: "Els agents nous van aquí. {program} desa aquesta carpeta a internet.",
    homeCopied: "Els agents nous van aquí i Agent Hub els copia als teus llocs de còpia.",
    homeSameDisk:
      "Els agents nous van aquí. Les seves còpies són al mateix disc, així que no serveixen si s'espatlla. Afegeix un lloc en un altre disc o a internet.",
    homeHere:
      "Els agents nous van aquí. La carpeta només és en aquest ordinador, així que necessiten un lloc de còpia.",
    homeDisk: "Els agents nous van aquí, en un altre disc. També necessiten un lloc de còpia.",
    change: "Canvia",
    changeText: "Els agents que ja tens es queden on són.",
  },
});
