import { defineMessages } from "../../app/i18n/index.ts";

// The help pages. Short sentences and the plain words of the tutorial: "the brain", "memory",
// "skills", "results". The titles are in `src/web/app/help.tsx`.
export const messages = defineMessages({
  en: {
    inFolder: "In its folder: {name}",
    namePanel: "Its panel",
    nameExports: "Its results",
    nameSkills: "Its procedures",
    nameMemory: "Its memory",
    nameInfo: "Its description",
    nav: "Help",
    title: "Help",
    intro: "Short answers. Pick a question.",
    all: "All questions",

    agent1: "A normal AI chat forgets. Every time, you explain the same things again.",
    agent2:
      "An agent remembers. It lives in a folder on your computer. There it keeps who it is, what it knows about you, and what it has made for you.",
    agent3:
      "The AI is its brain. The folder is its home. You can change the brain, and the agent is still yours.",
    agent4: "For a quick question with no agent, use “Chat with no agent”, beside your agents.",
    agentPicture: "The brain and the folder together make an agent",
    brain: "The brain",
    brainText: "the AI",
    home: "The folder",
    homeText: "its home and its memory",
    result: "Your agent",
    resultText: "it knows you and helps you",

    folder1: "Normal files. You can open them, copy them or print them.",
    rowInfo: "Its job, and how it behaves.",
    rowMemory: "What it remembers: your class, your clients, your goals.",
    rowSkills: "What it knows how to do, step by step, such as preparing an exam.",
    rowExports: "What it has made for you.",
    rowPanel: "A page of its own. Not every agent has one.",
    folder2: "You do not need to touch any of this. Ask the agent, and it changes its own files.",

    good1:
      "Give it one topic, with all that belongs to it. “My 4th grade classes” works better than “everything”.",
    good2: "Tell it who you are and what you want, as you would tell a new helper on the first day.",
    good3: "Give it real examples: an exam that you like, or an old invoice.",
    good4: "When it does something wrong, say how you want it, and add: “remember this”.",
    good5:
      "When you ask for the same thing often, say: “make this a procedure”. Next time, you only tap its name and send.",
    goodLink: "Create an agent",

    phone1:
      "Your computer does the work, and your phone is a window to it. So the computer must be on and connected to the internet.",
    phonePicture: "The phone reaches the computer through a private connection",
    phonePhone: "Your phone",
    phonePrivate: "private",
    phoneComputer: "Your computer",
    phoneStep1: "On the computer, open “Other devices” and follow the steps.",
    phoneStep2: "On the phone, install the Tailscale app. Sign in with the same account as on the computer.",
    phoneStep3: "With the phone's camera, scan the square code that the computer shows.",
    phoneStep4:
      "The phone shows four letters. On the computer, Agent Hub asks for them: type them and press “Allow”.",
    phoneLink: "Open “Other devices”",

    backups1:
      "A backup is a second copy of your agents in another place. If the computer breaks, or you delete something, you restore them.",
    backupsPicture: "Each change goes from the computer to your backup places",
    backupsDisk: "Another disk",
    backupsOr: "or",
    backupsCloud: "The internet",
    backups2:
      "First you choose a place. From then on, Agent Hub copies each change by itself, after a few seconds. It also keeps daily copies of the last two weeks. The chats in Chat, with no agent, are not copied.",
    backups3:
      "The best place is a folder of Google Drive, OneDrive, Dropbox or, on a Mac, iCloud Drive. Your agents can live there: the program keeps them online, and Agent Hub keeps their daily copies on this computer.",
    backups4:
      "Another disk is good too: Agent Hub copies your agents to it. A copy on the same disk helps when you delete something by mistake, but not when the disk breaks.",
    backupsLink: "See my backups",
    restoreLink: "Restore an agent",

    red1: "Do not worry. Your agents and their files are still there. Red means that something needs you.",
    redStep1: "Open Settings. The problem is at the top.",
    redStep2: "Press its button. It takes you to the right place.",
    redStep3: "Follow the step that you see there.",
    redLink: "Open Settings",
    redPageTitle: "The page does not open on the computer",
    redPageText:
      "Open Agent Hub from the Start menu of the computer, or from its apps on Linux. On a Mac, press Command and Space, type Agent Hub and press Return. If it cannot start, it says why and what to do. If the page still does not open, turn the computer off and on again.",
    redPhoneTitle: "The phone does not connect",
    redPhoneText:
      "Check that the computer is on and not asleep. Then check that the Tailscale app says Connected on both.",
    redUpdateTitle: "Agent Hub does not update for a week",
    redUpdateText: "Install it again, the same way as the first time. Your agents and your settings stay.",
    installLink: "How to install (opens a new tab)",

    ai1: "The AI is the brain of your agents. Agent Hub is free. The AI belongs to another company, with its own account and its own price.",
    ai2: "You can change it whenever you want. Your agents stay the same.",
    ai3: "If it says that you reached your limit, wait until later. In an account that you pay by use, you can also add credit.",
    aiLink: "Choose or change the AI",

    level1:
      "In the box where you write, you choose how much the AI thinks before it answers. More intelligence takes longer and uses more of your plan or your credit.",
    levelBasic: "Basic",
    levelBasicText:
      "Fast, and uses the least. To translate, say something in other words, or check the grammar of a sentence.",
    levelNormal: "Normal",
    levelNormalText:
      "Good for almost everything: to prepare activities, correct exercises or write an email. It is what every new chat uses.",
    levelMaximum: "Maximum",
    levelMaximumText:
      "Slow, and uses much more. For a hard problem, or a plan with many parts, such as a whole term.",
    level2:
      "You can change it at any time, also in the middle of a chat. If an answer falls short, ask again with more.",

    privacy1:
      "Your agents, their files and your chats are on your computer. Agent Hub has no place of its own on the internet, and nobody at Agent Hub sees them.",
    privacy2:
      "To answer you, the AI has to read. What you write, and the files that the agent reads, go to the company of your AI: Anthropic for Claude, OpenAI for ChatGPT, Google for Antigravity. With Pi, they go to the service that you chose.",
    privacy3:
      "So do not give an agent things that you may not share, such as data about pupils or patients. Ask at work first. Initials instead of names help a little, but people may still guess who it is.",
    privacy4: "Your copies go only to the places that you choose.",
    privacy5:
      "Do several people use this computer? Settings, Profiles gives each one their own Agent Hub, with a password if they want. It does not hide the files from someone who uses the same computer account.",
  },
  es: {
    inFolder: "En su carpeta: {name}",
    namePanel: "Su panel",
    nameExports: "Sus resultados",
    nameSkills: "Sus procedimientos",
    nameMemory: "Su memoria",
    nameInfo: "Su descripción",
    nav: "Ayuda",
    title: "Ayuda",
    intro: "Respuestas cortas. Elige una pregunta.",
    all: "Todas las preguntas",

    agent1: "Un chat de IA normal se olvida de todo. Cada vez tienes que explicarle lo mismo.",
    agent2:
      "Un agente se acuerda. Vive en una carpeta de tu ordenador. Ahí guarda quién es, lo que sabe de ti y lo que ha hecho para ti.",
    agent3:
      "La IA es su cerebro. La carpeta es su casa. Puedes cambiar el cerebro y el agente sigue siendo tuyo.",
    agent4: "Para una pregunta rápida sin ningún agente, usa «Chat sin agente», junto a tus agentes.",
    agentPicture: "El cerebro y la carpeta juntos forman un agente",
    brain: "El cerebro",
    brainText: "la IA",
    home: "La carpeta",
    homeText: "su casa y su memoria",
    result: "Tu agente",
    resultText: "te conoce y te ayuda",

    folder1: "Archivos normales. Puedes abrirlos, copiarlos o imprimirlos.",
    rowInfo: "Su trabajo y cómo se comporta.",
    rowMemory: "Lo que recuerda: tu clase, tus clientes, tus objetivos.",
    rowSkills: "Lo que sabe hacer, paso a paso, como preparar un examen.",
    rowExports: "Lo que ha hecho para ti.",
    rowPanel: "Una página propia. No todos los agentes la tienen.",
    folder2: "No hace falta que toques nada de esto. Pídeselo al agente y él cambia sus propios archivos.",

    good1: "Dale un tema, con todo lo que incluya. «Mis clases de cuarto» funciona mejor que «todo».",
    good2: "Dile quién eres y qué quieres, como se lo dirías a un ayudante nuevo el primer día.",
    good3: "Dale ejemplos de verdad: un examen que te guste o una factura antigua.",
    good4: "Cuando haga algo mal, dile cómo lo quieres y añade: «acuérdate de esto».",
    good5:
      "Cuando pidas lo mismo muchas veces, dile: «convierte esto en un procedimiento». La próxima vez solo tendrás que tocar su nombre y enviarlo.",
    goodLink: "Crear un agente",

    phone1:
      "Tu ordenador hace el trabajo y tu móvil es una ventana para verlo. Por eso el ordenador tiene que estar encendido y conectado a internet.",
    phonePicture: "El móvil llega al ordenador por una conexión privada",
    phonePhone: "Tu móvil",
    phonePrivate: "privada",
    phoneComputer: "Tu ordenador",
    phoneStep1: "En el ordenador, abre «Otros dispositivos» y sigue los pasos.",
    phoneStep2:
      "En el móvil, instala la app de Tailscale. Inicia sesión con la misma cuenta que en el ordenador.",
    phoneStep3: "Con la cámara del móvil, escanea el código cuadrado que muestra el ordenador.",
    phoneStep4:
      "El móvil muestra cuatro letras. En el ordenador, Agent Hub te las pide: escríbelas y pulsa «Permitir».",
    phoneLink: "Abrir «Otros dispositivos»",

    backups1:
      "Una copia de seguridad es una segunda copia de tus agentes en otro lugar. Si el ordenador se estropea o borras algo, puedes recuperarlos.",
    backupsPicture: "Cada cambio va del ordenador a tus lugares de copia",
    backupsDisk: "Otro disco",
    backupsOr: "o",
    backupsCloud: "Internet",
    backups2:
      "Primero eliges un lugar. A partir de ahí, Agent Hub copia cada cambio a los pocos segundos, sin que hagas nada. Además, guarda las copias diarias de las últimas dos semanas. Los chats de Chat, sin agente, no se copian.",
    backups3:
      "El mejor lugar es una carpeta de Google Drive, OneDrive, Dropbox o, en un Mac, iCloud Drive. Tus agentes pueden vivir ahí: el programa los guarda en internet y Agent Hub guarda sus copias diarias en este ordenador.",
    backups4:
      "Otro disco también es buena idea: Agent Hub copia ahí tus agentes. Una copia en el mismo disco ayuda si borras algo por error, pero no si el disco se estropea.",
    backupsLink: "Ver copias de seguridad",
    restoreLink: "Recuperar un agente",

    red1: "No te preocupes. Tus agentes y sus archivos siguen ahí. El rojo quiere decir que algo necesita tu atención.",
    redStep1: "Abre Ajustes. El problema aparece arriba del todo.",
    redStep2: "Pulsa su botón. Te lleva al sitio correcto.",
    redStep3: "Sigue el paso que veas allí.",
    redLink: "Abrir Ajustes",
    redPageTitle: "La página no se abre en el ordenador",
    redPageText:
      "Abre Agent Hub desde el menú Inicio del ordenador, o desde sus aplicaciones en Linux. En un Mac, pulsa Comando y Espacio, escribe Agent Hub y pulsa Intro. Si no puede arrancar, te dirá por qué y qué hacer. Si la página sigue sin abrirse, apaga el ordenador y vuelve a encenderlo.",
    redPhoneTitle: "El móvil no se conecta",
    redPhoneText:
      "Comprueba que el ordenador está encendido y no está en reposo. Después, comprueba que la app de Tailscale indica «Connected» en los dos.",
    redUpdateTitle: "Agent Hub lleva una semana sin actualizarse",
    redUpdateText: "Instálalo otra vez, igual que la primera vez. Tus agentes y tus ajustes se quedan.",
    installLink: "Cómo instalarlo (se abre en otra pestaña)",

    ai1: "La IA es el cerebro de tus agentes. Agent Hub es gratis. La IA es de otra empresa, con su propia cuenta y su propio precio.",
    ai2: "Puedes cambiarla cuando quieras. Tus agentes siguen igual.",
    ai3: "Si te dice que has llegado al límite, espera un tiempo. Si en esa cuenta pagas por lo que usas, también puedes añadir saldo.",
    aiLink: "Elegir o cambiar la IA",

    level1:
      "En la caja donde escribes eliges cuánto piensa la IA antes de responder. Con más inteligencia tarda más y gasta más de tu plan o de tu saldo.",
    levelBasic: "Básica",
    levelBasicText:
      "Rápida, y la que menos gasta. Para traducir, decir algo con otras palabras o revisar la gramática de una frase.",
    levelNormal: "Normal",
    levelNormalText:
      "Va bien para casi todo: preparar actividades, corregir ejercicios o escribir un correo. Es la que usa cada chat nuevo.",
    levelMaximum: "Máxima",
    levelMaximumText:
      "Lenta, y gasta mucho más. Para un problema difícil o un plan con muchas partes, como un trimestre entero.",
    level2:
      "Puedes cambiarla cuando quieras, también a mitad de un chat. Si una respuesta se queda corta, vuelve a preguntar con más.",

    privacy1:
      "Tus agentes, sus archivos y tus chats están en tu ordenador. Agent Hub no tiene un sitio propio en internet y nadie de Agent Hub los ve.",
    privacy2:
      "Para responderte, la IA tiene que leer. Lo que escribes y los archivos que lee el agente van a la empresa de tu IA: Anthropic si usas Claude, OpenAI si usas ChatGPT y Google si usas Antigravity. Con Pi, van al servicio que hayas elegido.",
    privacy3:
      "Por eso, no le des a un agente nada que no puedas compartir, como datos de alumnos o pacientes. Pregunta antes en tu trabajo. Poner iniciales en lugar de nombres ayuda un poco, pero aun así alguien puede adivinar quién es.",
    privacy4: "Tus copias van solo a los lugares que tú elijas.",
    privacy5:
      "¿Varias personas usáis este ordenador? En Ajustes, Perfiles, cada una puede tener su propio Agent Hub, con contraseña si quiere. Eso no esconde los archivos a quien use la misma cuenta del ordenador.",
  },
  ca: {
    inFolder: "A la seva carpeta: {name}",
    namePanel: "El seu panell",
    nameExports: "Els seus resultats",
    nameSkills: "Els seus procediments",
    nameMemory: "La seva memòria",
    nameInfo: "La seva descripció",
    nav: "Ajuda",
    title: "Ajuda",
    intro: "Respostes curtes. Tria una pregunta.",
    all: "Totes les preguntes",

    agent1: "Un xat d'IA normal s'oblida de tot. Cada vegada has d'explicar el mateix.",
    agent2:
      "Un agent se'n recorda. Viu en una carpeta del teu ordinador. Allà guarda qui és, el que sap de tu i el que ha fet per a tu.",
    agent3:
      "La IA és el seu cervell. La carpeta és casa seva. Pots canviar el cervell i l'agent continua sent teu.",
    agent4:
      "Per a una pregunta ràpida sense cap agent, fes servir «Xat sense agent», al costat dels teus agents.",
    agentPicture: "El cervell i la carpeta junts fan un agent",
    brain: "El cervell",
    brainText: "la IA",
    home: "La carpeta",
    homeText: "casa seva i la seva memòria",
    result: "El teu agent",
    resultText: "et coneix i t'ajuda",

    folder1: "Fitxers normals. Els pots obrir, copiar o imprimir.",
    rowInfo: "La seva feina i com es comporta.",
    rowMemory: "El que recorda: la teva classe, els teus clients, els teus objectius.",
    rowSkills: "El que sap fer, pas a pas, com ara preparar un examen.",
    rowExports: "El que ha fet per a tu.",
    rowPanel: "Una pàgina pròpia. No tots els agents en tenen.",
    folder2: "No cal que toquis res de tot això. Demana-ho a l'agent i ell mateix canvia els seus fitxers.",

    good1:
      "Dona-li un tema, amb tot el que inclogui. «Les meves classes de quart» funciona millor que «tot».",
    good2: "Digues-li qui ets i què vols, com ho faries amb un ajudant nou el primer dia.",
    good3: "Dona-li exemples de veritat: un examen que t'agradi o una factura antiga.",
    good4: "Quan faci alguna cosa malament, digues-li com ho vols i afegeix: «recorda això».",
    good5:
      "Quan demanis el mateix sovint, digues-li: «converteix això en un procediment». La pròxima vegada només hauràs de tocar el seu nom i enviar-ho.",
    goodLink: "Crea un agent",

    phone1:
      "El teu ordinador fa la feina i el mòbil és una finestra per veure-la. Per això l'ordinador ha d'estar engegat i connectat a internet.",
    phonePicture: "El mòbil arriba a l'ordinador per una connexió privada",
    phonePhone: "El teu mòbil",
    phonePrivate: "privada",
    phoneComputer: "El teu ordinador",
    phoneStep1: "A l'ordinador, obre «Altres dispositius» i segueix els passos.",
    phoneStep2:
      "Al mòbil, instal·la l'app de Tailscale. Inicia sessió amb el mateix compte que a l'ordinador.",
    phoneStep3: "Amb la càmera del mòbil, escaneja el codi quadrat que mostra l'ordinador.",
    phoneStep4:
      "El mòbil mostra quatre lletres. A l'ordinador, Agent Hub te les demana: escriu-les i prem «Permet».",
    phoneLink: "Obre «Altres dispositius»",

    backups1:
      "Una còpia de seguretat és una segona còpia dels teus agents en un altre lloc. Si l'ordinador s'espatlla o esborres alguna cosa, els pots recuperar.",
    backupsPicture: "Cada canvi va de l'ordinador als teus llocs de còpia",
    backupsDisk: "Un altre disc",
    backupsOr: "o",
    backupsCloud: "Internet",
    backups2:
      "Primer tries un lloc. A partir d'aquí, Agent Hub copia cada canvi al cap d'uns segons, sense que facis res. A més, conserva les còpies diàries de les últimes dues setmanes. Els xats de Xat, sense agent, no es copien.",
    backups3:
      "El millor lloc és una carpeta de Google Drive, OneDrive, Dropbox o, en un Mac, iCloud Drive. Els teus agents hi poden viure: el programa els desa a internet i Agent Hub en desa les còpies diàries en aquest ordinador.",
    backups4:
      "Un altre disc també és bona idea: Agent Hub hi copia els teus agents. Una còpia al mateix disc ajuda si esborres alguna cosa per error, però no si el disc s'espatlla.",
    backupsLink: "Obre les còpies de seguretat",
    restoreLink: "Recupera un agent",

    red1: "No pateixis. Els teus agents i els seus fitxers continuen allà. El vermell vol dir que hi ha una cosa que necessita la teva atenció.",
    redStep1: "Obre Configuració. El problema surt a dalt de tot.",
    redStep2: "Prem el botó del problema. Et porta on cal.",
    redStep3: "Fes el pas que hi veuràs.",
    redLink: "Obre Configuració",
    redPageTitle: "La pàgina no s'obre a l'ordinador",
    redPageText:
      "Obre Agent Hub des del menú Inici de l'ordinador, o des de les seves aplicacions a Linux. En un Mac, prem Ordre i Espai, escriu Agent Hub i prem Retorn. Si no es pot engegar, et dirà per què i què has de fer. Si la pàgina encara no s'obre, apaga l'ordinador i torna'l a engegar.",
    redPhoneTitle: "El mòbil no es connecta",
    redPhoneText:
      "Comprova que l'ordinador està engegat i no està en repòs. Després, comprova que l'app de Tailscale diu Connected a tots dos.",
    redUpdateTitle: "Fa una setmana que Agent Hub no s'actualitza",
    redUpdateText:
      "Torna'l a instal·lar, igual que la primera vegada. Els teus agents i la teva configuració es conserven.",
    installLink: "Com s'instal·la (s'obre en una altra pestanya)",

    ai1: "La IA és el cervell dels teus agents. Agent Hub és gratuït. La IA és d'una altra empresa, amb el seu compte i el seu preu.",
    ai2: "La pots canviar quan vulguis. Els teus agents continuen igual.",
    ai3: "Si et diu que has arribat al límit, espera una estona. Si en aquell compte pagues pel que fas servir, també hi pots afegir saldo.",
    aiLink: "Tria o canvia la IA",

    level1:
      "A la caixa on escrius tries quant pensa la IA abans de respondre. Amb més intel·ligència triga més i gasta més del teu pla o del teu saldo.",
    levelBasic: "Bàsica",
    levelBasicText:
      "Ràpida, i la que menys gasta. Per traduir, dir una cosa amb altres paraules o revisar la gramàtica d'una frase.",
    levelNormal: "Normal",
    levelNormalText:
      "Va bé per a gairebé tot: preparar activitats, corregir exercicis o escriure un correu. És la que fa servir cada xat nou.",
    levelMaximum: "Màxima",
    levelMaximumText:
      "Lenta, i gasta molt més. Per a un problema difícil o un pla amb moltes parts, com un trimestre sencer.",
    level2:
      "La pots canviar quan vulguis, també a mig xat. Si una resposta es queda curta, torna a preguntar amb més.",

    privacy1:
      "Els teus agents, els seus fitxers i els teus xats són al teu ordinador. Agent Hub no té cap lloc propi a internet i ningú d'Agent Hub els veu.",
    privacy2:
      "Per respondre't, la IA ha de llegir. El que escrius i els fitxers que llegeix l'agent van a l'empresa de la teva IA: Anthropic si fas servir Claude, OpenAI si fas servir ChatGPT i Google si fas servir Antigravity. Amb Pi, van al servei que hagis triat.",
    privacy3:
      "Per això, no donis a un agent res que no puguis compartir, com dades d'alumnes o pacients. Pregunta-ho abans a la feina. Posar inicials en lloc de noms ajuda una mica, però tot i així algú pot endevinar qui és.",
    privacy4: "Les teves còpies només van als llocs que tries.",
    privacy5:
      "Feu servir aquest ordinador entre diverses persones? A Configuració, Perfils, cadascuna pot tenir el seu Agent Hub, amb contrasenya si vol. Això no amaga els fitxers a qui faci servir el mateix compte de l'ordinador.",
  },
});
