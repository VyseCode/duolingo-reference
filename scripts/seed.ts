import { readFileSync, existsSync } from "node:fs";
for (const p of [".env.local", ".env"]) {
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "../src/lib/db";
import { Course, Exercise, Lesson, LessonProgress, Unit, User } from "../src/lib/models";
import { weekKeyOf, dayKeyOf } from "../src/lib/grading";

type ExDef = {
  type: "multiple-choice" | "fill-blank" | "matching" | "translate" | "listening" | "speaking";
  prompt: string; promptTranslation?: string; options?: string[]; correctAnswer: string;
  pairs?: { left: string; right: string }[]; transcript?: string;
  targetPhrase?: string; pronunciationHint?: string;
};

const COURSES = [
  { slug: "spanish", name: "Spanish", nativeName: "Español", flagBadge: "ES", flagColor: "#ff4b4b", description: "Learn Spanish for travel, food, and everyday conversation.", learners: 1240000 },
  { slug: "french", name: "French", nativeName: "Français", flagBadge: "FR", flagColor: "#1cb0f6", description: "Learn French for cafés, museums, and polite small talk.", learners: 980000 },
  { slug: "german", name: "German", nativeName: "Deutsch", flagBadge: "DE", flagColor: "#ffc800", description: "Learn German for work, study, and ordering precisely.", learners: 760000 },
];

const UNIT_COLORS = ["#58cc02", "#1cb0f6", "#ff9600", "#ce82ff", "#ff4b4b"];

function mc(prompt: string, correct: string, wrong: string[], promptTranslation = ""): ExDef {
  return { type: "multiple-choice", prompt, correctAnswer: correct, options: [correct, ...wrong], promptTranslation };
}
function fb(prompt: string, correct: string, options: string[], promptTranslation = ""): ExDef {
  return { type: "fill-blank", prompt, correctAnswer: correct, options, promptTranslation };
}
function tr(prompt: string, correct: string): ExDef {
  return { type: "translate", prompt, correctAnswer: correct };
}
function mt(pairs: { left: string; right: string }[]): ExDef {
  return { type: "matching", prompt: "Match each pair", correctAnswer: pairs.map((p) => `${p.left}=${p.right}`).join("|"), pairs };
}
function li(transcript: string, prompt: string, correct: string, wrong: string[], promptTranslation = ""): ExDef {
  return { type: "listening", prompt, correctAnswer: correct, options: [correct, ...wrong], transcript, promptTranslation };
}
// Simulated speaking (issue #1): correctAnswer is the self-rating token the server expects — never shown to the client.
function sp(targetPhrase: string, pronunciationHint: string, promptTranslation = ""): ExDef {
  return { type: "speaking", prompt: "Say it out loud (simulated)", correctAnswer: "said-it-well", targetPhrase, pronunciationHint, promptTranslation };
}

const SPANISH_UNITS: { title: string; guideText: string; lessons: { title: string; exercises: ExDef[] }[] }[] = [
  {
    title: "Unit 1: Greetings & Basics", guideText: "Say hello, introduce yourself, and ask simple questions.",
    lessons: [
      { title: "Hello & Goodbye", exercises: [
        mc("How do you say 'hello' in Spanish?", "Hola", ["Adiós", "Gracias", "Por favor"], "¿Cómo se dice 'hello'?"),
        fb("Complete: ___ días (Good days)", "Buenos", ["Buenos", "Buenas", "Bueno"], "Buenos días"),
        tr("Translate: Good morning", "Buenos días"),
        mt([{ left: "Hola", right: "Hello" }, { left: "Adiós", right: "Goodbye" }, { left: "Gracias", right: "Thank you" }]),
        li("Buenas tardes, ¿cómo estás?", "What does the speaker say?", "Good afternoon, how are you?", ["Good night, sleep well", "See you tomorrow"]),
        mc("Which is 'please'?", "Por favor", ["De nada", "Perdón", "Claro"], "Por favor"),
        tr("Translate: Thank you very much", "Muchas gracias"),
        fb("Complete: Hasta ___ (See you ___)", "luego", ["luego", "pronto", "ahora"], "Hasta luego"),
        sp("Buenos días", "BWEH-nos DEE-as", "Good morning"),
      ]},
      { title: "Introducing Yourself", exercises: [
        mc("How do you say 'My name is Ana'?", "Me llamo Ana", ["Soy Ana", "Estoy Ana", "Tengo Ana"], "Me llamo Ana"),
        tr("Translate: I am from Spain", "Soy de España"),
        fb("Complete: ¿De ___ eres? (Where are you from?)", "dónde", ["dónde", "cuándo", "cómo"], "¿De dónde eres?"),
        mt([{ left: "Soy", right: "I am" }, { left: "Eres", right: "You are" }, { left: "Es", right: "He/She is" }]),
        li("Me llamo Carlos y soy de México.", "What is the speaker's name?", "Carlos", ["Carlos y soy de México", "México"], "Me llamo Carlos"),
        mc("Which means 'Nice to meet you'?", "Mucho gusto", ["Buen provecho", "Salud", "Bienvenido"], "Mucho gusto"),
        tr("Translate: Where are you from?", "¿De dónde eres?"),
        fb("Complete: Yo ___ de Chile. (I am from Chile)", "soy", ["soy", "eres", "es"], "Yo soy de Chile"),
        sp("Me llamo Ana", "MEH YAH-mo AH-nah", "My name is Ana"),
      ]},
      { title: "Numbers & Time", exercises: [
        mc("What is 'three' in Spanish?", "Tres", ["Dos", "Cuatro", "Cinco"], "Tres"),
        fb("Complete: uno, dos, ___ (one, two, ___)", "tres", ["tres", "cuatro", "seis"], "uno, dos, tres"),
        tr("Translate: It is three o'clock", "Son las tres"),
        mt([{ left: "Uno", right: "One" }, { left: "Cinco", right: "Five" }, { left: "Diez", right: "Ten" }]),
        li("Son las cinco de la tarde.", "What time is it?", "Five in the afternoon", ["Five in the morning", "Three in the afternoon"]),
        mc("Which is 'today'?", "Hoy", ["Mañana", "Ayer", "Ahora"], "Hoy"),
        tr("Translate: See you tomorrow", "Hasta mañana"),
        fb("Complete: ¿Qué hora ___? (What time is it?)", "es", ["es", "son", "está"], "¿Qué hora es?"),
        sp("Son las tres", "SON las TRES", "It is three o'clock"),
      ]},
      { title: "Polite Phrases", exercises: [
        mc("How do you say 'Excuse me'?", "Perdón", ["Gracias", "Hola", "Adiós"], "Perdón"),
        tr("Translate: You are welcome", "De nada"),
        fb("Complete: ___ favor (Please, literally 'by favor')", "Por", ["Por", "Para", "Con"], "Por favor"),
        mt([{ left: "Perdón", right: "Excuse me" }, { left: "De nada", right: "You're welcome" }, { left: "Claro", right: "Of course" }]),
        li("Con permiso, ¿puedo pasar?", "What is the speaker asking?", "Excuse me, may I pass?", ["Thank you, goodbye", "Where is the station?"]),
        mc("Which means 'Of course'?", "Claro", ["Quizás", "También", "Todavía"], "Claro"),
        tr("Translate: Excuse me, please", "Perdón, por favor"),
        fb("Complete: Muchas ___ (Thank you very much)", "gracias", ["gracias", "favor", "veces"], "Muchas gracias"),
        sp("Muchas gracias", "MOO-chas GRAH-see-as", "Thank you very much"),
      ]},
    ],
  },
  {
    title: "Unit 2: Food & Drink", guideText: "Order at a café, name foods, and ask for the bill.",
    lessons: [
      { title: "At the Café", exercises: [
        mc("How do you say 'coffee'?", "Café", ["Té", "Leche", "Agua"], "Café"),
        fb("Complete: Quisiera un ___ (I would like a coffee)", "café", ["café", "té", "pan"], "Quisiera un café"),
        tr("Translate: I would like water, please", "Quisiera agua, por favor"),
        mt([{ left: "Café", right: "Coffee" }, { left: "Té", right: "Tea" }, { left: "Agua", right: "Water" }]),
        li("Un café con leche, por favor.", "What is being ordered?", "A coffee with milk", ["A tea with lemon", "A glass of water"]),
        mc("Which is 'the bill'?", "La cuenta", ["El menú", "La mesa", "El plato"], "La cuenta"),
        tr("Translate: The bill, please", "La cuenta, por favor"),
        fb("Complete: La cuenta, ___ favor", "por", ["por", "para", "con"], "La cuenta, por favor"),
        sp("Un café con leche, por favor", "oon kah-FEH kon LEH-cheh, por fah-VOR", "A coffee with milk, please"),
      ]},
      { title: "Food Words", exercises: [
        mc("What is 'bread' in Spanish?", "Pan", ["Queso", "Arroz", "Pollo"], "Pan"),
        fb("Complete: Me gusta el ___ (I like cheese)", "queso", ["queso", "pan", "sal"], "Me gusta el queso"),
        tr("Translate: I like bread", "Me gusta el pan"),
        mt([{ left: "Pan", right: "Bread" }, { left: "Queso", right: "Cheese" }, { left: "Pollo", right: "Chicken" }]),
        li("El pollo con arroz está muy rico.", "What is tasty?", "The chicken with rice", ["The bread with cheese", "The cold water"]),
        mc("Which means 'rice'?", "Arroz", ["Pan", "Sopa", "Ensalada"], "Arroz"),
        tr("Translate: The soup is delicious", "La sopa está deliciosa"),
        fb("Complete: La ensalada está ___ (The salad is fresh)", "fresca", ["fresca", "fría", "rica"], "La ensalada está fresca"),
        sp("La sopa está deliciosa", "lah SO-pah es-TAH deh-lee-see-OH-sah", "The soup is delicious"),
      ]},
      { title: "Ordering Politely", exercises: [
        mc("How do you say 'I would like...'?", "Quisiera", ["Quiero", "Tengo", "Puedo"], "Quisiera"),
        fb("Complete: ¿Qué ___ tomar? (What would you like to drink?)", "desea", ["desea", "quiere", "tiene"], "¿Qué desea tomar?"),
        tr("Translate: What would you like?", "¿Qué desea?"),
        mt([{ left: "Quisiera", right: "I would like" }, { left: "Desea", right: "Would you like" }, { left: "Traer", right: "To bring" }]),
        li("¿Puede traerme la cuenta?", "What is being requested?", "Can you bring me the bill?", ["Can you bring me water?", "Can I see the menu?"]),
        mc("Which is 'menu'?", "El menú", ["La cuenta", "El plato", "La mesa"], "El menú"),
        tr("Translate: Can I see the menu?", "¿Puedo ver el menú?"),
        fb("Complete: ___ traerme agua? (Can you bring me water?)", "Puede", ["Puede", "Quiere", "Desea"], "¿Puede traerme agua?"),
        sp("¿Puede traerme la cuenta?", "PWEH-deh trah-ER-meh lah KWEN-tah", "Can you bring me the bill?"),
      ]},
      { title: "Breakfast & Lunch", exercises: [
        mc("What is 'breakfast'?", "Desayuno", ["Almuerzo", "Cena", "Merienda"], "Desayuno"),
        fb("Complete: El ___ es a las ocho (Breakfast is at eight)", "desayuno", ["desayuno", "almuerzo", "cena"], "El desayuno"),
        tr("Translate: Lunch is at one", "El almuerzo es a la una"),
        mt([{ left: "Desayuno", right: "Breakfast" }, { left: "Almuerzo", right: "Lunch" }, { left: "Cena", right: "Dinner" }]),
        li("La cena es a las nueve.", "When is dinner?", "At nine", ["At eight", "At one"]),
        mc("Which means 'dinner'?", "Cena", ["Desayuno", "Almuerzo", "Merienda"], "Cena"),
        tr("Translate: Dinner is at nine", "La cena es a las nueve"),
        fb("Complete: Almuerzo a la ___ (Lunch at one)", "una", ["una", "uno", "dos"], "Almuerzo a la una"),
        sp("La cena es a las nueve", "lah SEH-nah es ah las NWEH-veh", "Dinner is at nine"),
      ]},
    ],
  },
  {
    title: "Unit 3: Travel & Directions", guideText: "Ask where things are and understand simple directions.",
    lessons: [
      { title: "Where Is...?", exercises: [
        mc("How do you ask 'Where is...?'?", "¿Dónde está...?", ["¿Cuándo es...?", "¿Cómo está...?", "¿Qué es...?"], "¿Dónde está?"),
        fb("Complete: ¿Dónde está el ___? (Where is the station?)", "baño", ["baño", "hotel", "parque"], "¿Dónde está el baño?"),
        tr("Translate: Where is the station?", "¿Dónde está la estación?"),
        mt([{ left: "Dónde", right: "Where" }, { left: "Cuándo", right: "When" }, { left: "Cómo", right: "How" }]),
        li("La estación está cerca del hotel.", "Where is the station?", "Near the hotel", ["Far from the hotel", "Next to the park"]),
        mc("Which means 'near'?", "Cerca", ["Lejos", "Aquí", "Allí"], "Cerca"),
        tr("Translate: The hotel is near here", "El hotel está cerca de aquí"),
        fb("Complete: Está ___ del parque (It is far from the park)", "lejos", ["lejos", "cerca", "aquí"], "Está lejos del parque"),
        sp("¿Dónde está la estación?", "DON-deh es-TAH lah es-tah-see-ON", "Where is the station?"),
      ]},
      { title: "Left, Right, Straight", exercises: [
        mc("What is 'to the left'?", "A la izquierda", ["A la derecha", "Derecho", "Atrás"], "A la izquierda"),
        fb("Complete: Gire a la ___ (Turn right)", "derecha", ["derecha", "izquierda", "recta"], "Gire a la derecha"),
        tr("Translate: Turn left", "Gire a la izquierda"),
        mt([{ left: "Izquierda", right: "Left" }, { left: "Derecha", right: "Right" }, { left: "Derecho", right: "Straight" }]),
        li("Siga derecho dos cuadras.", "What should you do?", "Go straight two blocks", ["Turn left at the corner", "Stop here"]),
        mc("Which means 'straight ahead'?", "Derecho", ["Izquierda", "Derecha", "Cerca"], "Derecho"),
        tr("Translate: Go straight", "Siga derecho"),
        fb("Complete: Dos ___ más (Two more blocks)", "cuadras", ["cuadras", "calles", "veces"], "Dos cuadras más"),
        sp("Siga derecho dos cuadras", "SEE-gah deh-REH-cho dos KWAH-dras", "Go straight two blocks"),
      ]},
      { title: "At the Hotel", exercises: [
        mc("How do you say 'reservation'?", "Reserva", ["Habitación", "Llave", "Recepción"], "Reserva"),
        fb("Complete: Tengo una ___ (I have a reservation)", "reserva", ["reserva", "habitación", "llave"], "Tengo una reserva"),
        tr("Translate: I have a reservation", "Tengo una reserva"),
        mt([{ left: "Reserva", right: "Reservation" }, { left: "Habitación", right: "Room" }, { left: "Llave", right: "Key" }]),
        li("Su habitación está en el segundo piso.", "Where is the room?", "On the second floor", ["On the first floor", "Next to reception"]),
        mc("Which is 'room'?", "Habitación", ["Reserva", "Llave", "Piso"], "Habitación"),
        tr("Translate: Your room is on the second floor", "Su habitación está en el segundo piso"),
        fb("Complete: La ___ está en recepción (The key is at reception)", "llave", ["llave", "reserva", "habitación"], "La llave"),
        sp("Tengo una reserva", "TEN-go OO-nah reh-SER-vah", "I have a reservation"),
      ]},
      { title: "Getting Around", exercises: [
        mc("What is 'bus' in Spanish?", "Autobús", ["Tren", "Avión", "Barco"], "Autobús"),
        fb("Complete: Tomo el ___ al centro (I take the bus downtown)", "autobús", ["autobús", "tren", "taxi"], "Tomo el autobús"),
        tr("Translate: I take the train", "Tomo el tren"),
        mt([{ left: "Autobús", right: "Bus" }, { left: "Tren", right: "Train" }, { left: "Taxi", right: "Taxi" }]),
        li("El tren sale a las diez.", "When does the train leave?", "At ten", ["At nine", "At eleven"]),
        mc("Which means 'train'?", "Tren", ["Autobús", "Avión", "Metro"], "Tren"),
        tr("Translate: The train leaves at ten", "El tren sale a las diez"),
        fb("Complete: El avión sale ___ la mañana (The plane leaves in the morning)", "por", ["por", "a", "en"], "por la mañana"),
        sp("El tren sale a las diez", "el TREN SAH-leh ah las DEE-es", "The train leaves at ten"),
      ]},
    ],
  },
];

const FRENCH_UNITS: typeof SPANISH_UNITS = [
  {
    title: "Unit 1: Bonjour Basics", guideText: "Greet people, introduce yourself, and be polite.",
    lessons: [
      { title: "Bonjour & Merci", exercises: [
        mc("How do you say 'hello' in French?", "Bonjour", ["Merci", "Au revoir", "S'il vous plaît"], "Bonjour"),
        fb("Complete: ___ matin (Good morning)", "Bon", ["Bon", "Bonne", "Beau"], "Bonjour / Bon matin"),
        tr("Translate: Good morning", "Bonjour"),
        mt([{ left: "Bonjour", right: "Hello" }, { left: "Merci", right: "Thank you" }, { left: "Au revoir", right: "Goodbye" }]),
        li("Bonjour, comment allez-vous ?", "What does the speaker say?", "Hello, how are you?", ["Goodbye, see you soon", "Thank you very much"]),
        mc("Which means 'thank you'?", "Merci", ["Bonjour", "Pardon", "Bienvenue"], "Merci"),
        tr("Translate: Thank you very much", "Merci beaucoup"),
        fb("Complete: Au ___ (Goodbye)", "revoir", ["revoir", "plaisir", "matin"], "Au revoir"),
        sp("Bonjour", "bon-ZHOOR", "Hello"),
      ]},
      { title: "Se Présenter", exercises: [
        mc("How do you say 'My name is...?'", "Je m'appelle...", ["Je suis...", "J'ai...", "Je vais..."], "Je m'appelle"),
        tr("Translate: I am from France", "Je suis de France"),
        fb("Complete: Je ___ de Lyon (I am from Lyon)", "suis", ["suis", "es", "est"], "Je suis de Lyon"),
        mt([{ left: "Je suis", right: "I am" }, { left: "Tu es", right: "You are" }, { left: "Il est", right: "He is" }]),
        li("Je m'appelle Marie et je suis de Paris.", "What is her name?", "Marie", ["Paris", "Marie et Paris"]),
        mc("Which means 'Nice to meet you'?", "Enchanté", ["Bienvenue", "Salut", "Bonne nuit"], "Enchanté"),
        tr("Translate: Where are you from?", "Tu es d'où ?"),
        fb("Complete: ___ plaisir (Nice to meet you)", "Au", ["Au", "En", "Le"], "Au plaisir"),
        sp("Enchanté", "on-shon-TAY", "Nice to meet you"),
      ]},
      { title: "Numbers & Days", exercises: [
        mc("What is 'two' in French?", "Deux", ["Un", "Trois", "Quatre"], "Deux"),
        fb("Complete: un, ___, trois (one, two, three)", "deux", ["deux", "trois", "cinq"], "un, deux, trois"),
        tr("Translate: It is Monday", "C'est lundi"),
        mt([{ left: "Un", right: "One" }, { left: "Cinq", right: "Five" }, { left: "Dix", right: "Ten" }]),
        li("Nous sommes mardi.", "What day is it?", "Tuesday", ["Monday", "Wednesday"]),
        mc("Which means 'today'?", "Aujourd'hui", ["Demain", "Hier", "Maintenant"], "Aujourd'hui"),
        tr("Translate: See you tomorrow", "À demain"),
        fb("Complete: À ___ (See you tomorrow)", "demain", ["demain", "hier", "aujourd'hui"], "À demain"),
        sp("À demain", "ah deh-MAN", "See you tomorrow"),
      ]},
      { title: "Politeness", exercises: [
        mc("How do you say 'please'?", "S'il vous plaît", ["Merci", "Pardon", "Bien sûr"], "S'il vous plaît"),
        tr("Translate: Excuse me", "Pardon"),
        fb("Complete: De ___ (You're welcome)", "rien", ["rien", "tout", "même"], "De rien"),
        mt([{ left: "Pardon", right: "Excuse me" }, { left: "De rien", right: "You're welcome" }, { left: "Bien sûr", right: "Of course" }]),
        li("Excusez-moi, s'il vous plaît.", "What is the speaker saying?", "Excuse me, please", ["Thank you, goodbye", "Where is it?"]),
        mc("Which means 'of course'?", "Bien sûr", ["Peut-être", "Aussi", "Encore"], "Bien sûr"),
        tr("Translate: Of course", "Bien sûr"),
        fb("Complete: Merci ___ (Thank you very much)", "beaucoup", ["beaucoup", "bien", "trop"], "Merci beaucoup"),
        sp("Merci beaucoup", "mair-SEE boh-KOO", "Thank you very much"),
      ]},
    ],
  },
  {
    title: "Unit 2: Café & Food", guideText: "Order drinks and food like a local.",
    lessons: [
      { title: "Au Café", exercises: [
        mc("How do you say 'coffee'?", "Café", ["Thé", "Lait", "Eau"], "Café"),
        fb("Complete: Un café, s'il vous ___ (A coffee, please)", "plaît", ["plaît", "plaît pas", "veut"], "Un café, s'il vous plaît"),
        tr("Translate: A coffee, please", "Un café, s'il vous plaît"),
        mt([{ left: "Café", right: "Coffee" }, { left: "Thé", right: "Tea" }, { left: "Eau", right: "Water" }]),
        li("Un thé au citron, s'il vous plaît.", "What is ordered?", "A tea with lemon", ["A coffee with milk", "A glass of water"]),
        mc("Which is 'the bill'?", "L'addition", ["Le menu", "La table", "Le plat"], "L'addition"),
        tr("Translate: The bill, please", "L'addition, s'il vous plaît"),
        fb("Complete: L'___, s'il vous plaît (The bill, please)", "addition", ["addition", "menu", "table"], "L'addition"),
        sp("Un café, s'il vous plaît", "an kah-FAY, seel voo PLAY", "A coffee, please"),
      ]},
      { title: "Food Words", exercises: [
        mc("What is 'bread' in French?", "Pain", ["Fromage", "Riz", "Poulet"], "Pain"),
        fb("Complete: J'aime le ___ (I like cheese)", "fromage", ["fromage", "pain", "sel"], "J'aime le fromage"),
        tr("Translate: I like bread", "J'aime le pain"),
        mt([{ left: "Pain", right: "Bread" }, { left: "Fromage", right: "Cheese" }, { left: "Poulet", right: "Chicken" }]),
        li("Le poulet avec du riz est délicieux.", "What is delicious?", "The chicken with rice", ["The bread with cheese", "The cold water"]),
        mc("Which means 'rice'?", "Riz", ["Pain", "Soupe", "Salade"], "Riz"),
        tr("Translate: The soup is delicious", "La soupe est délicieuse"),
        fb("Complete: La salade est ___ (The salad is fresh)", "fraîche", ["fraîche", "froide", "bonne"], "La salade est fraîche"),
        sp("La soupe est délicieuse", "lah SOOP ay day-lee-see-EUZ", "The soup is delicious"),
      ]},
      { title: "Ordering", exercises: [
        mc("How do you say 'I would like...'?", "Je voudrais", ["Je veux", "J'ai", "Je peux"], "Je voudrais"),
        fb("Complete: Je ___ un café (I would like a coffee)", "voudrais", ["voudrais", "veux", "peux"], "Je voudrais un café"),
        tr("Translate: What would you like?", "Qu'est-ce que vous désirez ?"),
        mt([{ left: "Je voudrais", right: "I would like" }, { left: "Vous désirez", right: "Would you like" }, { left: "Apporter", right: "To bring" }]),
        li("Pouvez-vous m'apporter l'addition ?", "What is requested?", "Can you bring me the bill?", ["Can you bring me water?", "Can I see the menu?"]),
        mc("Which is 'menu'?", "Le menu", ["L'addition", "Le plat", "La table"], "Le menu"),
        tr("Translate: Can I see the menu?", "Je peux voir le menu ?"),
        fb("Complete: ___ m'apporter de l'eau ? (Can you bring me water?)", "Pouvez-vous", ["Pouvez-vous", "Voulez-vous", "Désirez-vous"], "Pouvez-vous m'apporter de l'eau ?"),
        sp("Pouvez-vous m'apporter l'addition ?", "poo-vay-VOO mah-por-TAY lah-dee-see-ON", "Can you bring me the bill?"),
      ]},
      { title: "Meals", exercises: [
        mc("What is 'breakfast'?", "Petit déjeuner", ["Déjeuner", "Dîner", "Goûter"], "Petit déjeuner"),
        fb("Complete: Le ___ est à huit heures (Breakfast is at eight)", "petit déjeuner", ["petit déjeuner", "déjeuner", "dîner"], "Le petit déjeuner"),
        tr("Translate: Lunch is at one", "Le déjeuner est à une heure"),
        mt([{ left: "Petit déjeuner", right: "Breakfast" }, { left: "Déjeuner", right: "Lunch" }, { left: "Dîner", right: "Dinner" }]),
        li("Le dîner est à neuf heures.", "When is dinner?", "At nine", ["At eight", "At one"]),
        mc("Which means 'dinner'?", "Dîner", ["Petit déjeuner", "Déjeuner", "Goûter"], "Dîner"),
        tr("Translate: Dinner is at nine", "Le dîner est à neuf heures"),
        fb("Complete: Déjeuner à une ___ (Lunch at one o'clock)", "heure", ["heure", "heures", "fois"], "à une heure"),
        sp("Le dîner est à neuf heures", "luh dee-NAY ay tah nuv ER", "Dinner is at nine"),
      ]},
    ],
  },
  {
    title: "Unit 3: Travel in France", guideText: "Find places and understand directions.",
    lessons: [
      { title: "Où est...?", exercises: [
        mc("How do you ask 'Where is...?'?", "Où est... ?", ["Quand est... ?", "Comment est... ?", "Qu'est-ce que... ?"], "Où est ?"),
        fb("Complete: Où est le ___ ? (Where is the station?)", "gare", ["gare", "hôtel", "parc"], "Où est la gare ?"),
        tr("Translate: Where is the station?", "Où est la gare ?"),
        mt([{ left: "Où", right: "Where" }, { left: "Quand", right: "When" }, { left: "Comment", right: "How" }]),
        li("La gare est près de l'hôtel.", "Where is the station?", "Near the hotel", ["Far from the hotel", "Next to the park"]),
        mc("Which means 'near'?", "Près", ["Loin", "Ici", "Là-bas"], "Près"),
        tr("Translate: The hotel is near here", "L'hôtel est près d'ici"),
        fb("Complete: C'est ___ du parc (It is far from the park)", "loin", ["loin", "près", "ici"], "C'est loin du parc"),
        sp("Où est la gare ?", "oo ay lah GAR", "Where is the station?"),
      ]},
      { title: "Left & Right", exercises: [
        mc("What is 'to the left'?", "À gauche", ["À droite", "Tout droit", "Derrière"], "À gauche"),
        fb("Complete: Tournez à ___ (Turn right)", "droite", ["droite", "gauche", "droit"], "Tournez à droite"),
        tr("Translate: Turn left", "Tournez à gauche"),
        mt([{ left: "Gauche", right: "Left" }, { left: "Droite", right: "Right" }, { left: "Tout droit", right: "Straight ahead" }]),
        li("Continuez tout droit deux rues.", "What should you do?", "Go straight two streets", ["Turn left at the corner", "Stop here"]),
        mc("Which means 'straight ahead'?", "Tout droit", ["Gauche", "Droite", "Près"], "Tout droit"),
        tr("Translate: Go straight ahead", "Continuez tout droit"),
        fb("Complete: Deux ___ plus loin (Two streets further)", "rues", ["rues", "fois", "jours"], "Deux rues plus loin"),
        sp("Continuez tout droit", "kon-tee-nway too DRWA", "Go straight ahead"),
      ]},
      { title: "At the Hotel", exercises: [
        mc("How do you say 'reservation'?", "Réservation", ["Chambre", "Clé", "Réception"], "Réservation"),
        fb("Complete: J'ai une ___ (I have a reservation)", "réservation", ["réservation", "chambre", "clé"], "J'ai une réservation"),
        tr("Translate: I have a reservation", "J'ai une réservation"),
        mt([{ left: "Réservation", right: "Reservation" }, { left: "Chambre", right: "Room" }, { left: "Clé", right: "Key" }]),
        li("Votre chambre est au deuxième étage.", "Where is the room?", "On the second floor", ["On the first floor", "Next to reception"]),
        mc("Which is 'room'?", "Chambre", ["Réservation", "Clé", "Étage"], "Chambre"),
        tr("Translate: Your room is on the second floor", "Votre chambre est au deuxième étage"),
        fb("Complete: La ___ est à la réception (The key is at reception)", "clé", ["clé", "réservation", "chambre"], "La clé"),
        sp("J'ai une réservation", "zhay oon ray-zair-vah-see-ON", "I have a reservation"),
      ]},
      { title: "Getting Around", exercises: [
        mc("What is 'bus' in French?", "Bus", ["Train", "Avion", "Bateau"], "Bus"),
        fb("Complete: Je prends le ___ pour le centre (I take the bus downtown)", "bus", ["bus", "train", "taxi"], "Je prends le bus"),
        tr("Translate: I take the train", "Je prends le train"),
        mt([{ left: "Bus", right: "Bus" }, { left: "Train", right: "Train" }, { left: "Taxi", right: "Taxi" }]),
        li("Le train part à dix heures.", "When does the train leave?", "At ten", ["At nine", "At eleven"]),
        mc("Which means 'train'?", "Train", ["Bus", "Avion", "Métro"], "Train"),
        tr("Translate: The train leaves at ten", "Le train part à dix heures"),
        fb("Complete: L'avion part le ___ (The plane leaves in the morning)", "matin", ["matin", "soir", "jour"], "le matin"),
        sp("Le train part à dix heures", "luh tran par tah deez ER", "The train leaves at ten"),
      ]},
    ],
  },
];

const GERMAN_UNITS: typeof SPANISH_UNITS = [
  {
    title: "Unit 1: Hallo Basics", guideText: "Greet people and introduce yourself in German.",
    lessons: [
      { title: "Hallo & Danke", exercises: [
        mc("How do you say 'hello' in German?", "Hallo", ["Danke", "Auf Wiedersehen", "Bitte"], "Hallo"),
        fb("Complete: Guten ___ (Good morning)", "Morgen", ["Morgen", "Tag", "Abend"], "Guten Morgen"),
        tr("Translate: Good morning", "Guten Morgen"),
        mt([{ left: "Hallo", right: "Hello" }, { left: "Danke", right: "Thank you" }, { left: "Auf Wiedersehen", right: "Goodbye" }]),
        li("Guten Tag, wie geht es Ihnen?", "What does the speaker say?", "Good day, how are you?", ["Goodbye, see you soon", "Thank you very much"]),
        mc("Which means 'thank you'?", "Danke", ["Hallo", "Entschuldigung", "Willkommen"], "Danke"),
        tr("Translate: Thank you very much", "Vielen Dank"),
        fb("Complete: Auf ___ (Goodbye)", "Wiedersehen", ["Wiedersehen", "Morgen", "Tag"], "Auf Wiedersehen"),
        sp("Guten Morgen", "GOO-ten MOR-gen", "Good morning"),
      ]},
      { title: "Sich Vorstellen", exercises: [
        mc("How do you say 'My name is...?'", "Ich heiße...", ["Ich bin...", "Ich habe...", "Ich gehe..."], "Ich heiße"),
        tr("Translate: I am from Germany", "Ich bin aus Deutschland"),
        fb("Complete: Ich ___ aus Berlin (I am from Berlin)", "bin", ["bin", "bist", "ist"], "Ich bin aus Berlin"),
        mt([{ left: "Ich bin", right: "I am" }, { left: "Du bist", right: "You are" }, { left: "Er ist", right: "He is" }]),
        li("Ich heiße Anna und ich bin aus München.", "What is her name?", "Anna", ["München", "Anna und München"]),
        mc("Which means 'Nice to meet you'?", "Freut mich", ["Willkommen", "Hallo", "Gute Nacht"], "Freut mich"),
        tr("Translate: Where are you from?", "Woher bist du?"),
        fb("Complete: ___ mich (Nice to meet you)", "Freut", ["Freut", "Guten", "Vielen"], "Freut mich"),
        sp("Freut mich", "froyt meesh", "Nice to meet you"),
      ]},
      { title: "Numbers & Days", exercises: [
        mc("What is 'two' in German?", "Zwei", ["Eins", "Drei", "Vier"], "Zwei"),
        fb("Complete: eins, ___, drei (one, two, three)", "zwei", ["zwei", "drei", "fünf"], "eins, zwei, drei"),
        tr("Translate: It is Monday", "Es ist Montag"),
        mt([{ left: "Eins", right: "One" }, { left: "Fünf", right: "Five" }, { left: "Zehn", right: "Ten" }]),
        li("Heute ist Dienstag.", "What day is it?", "Tuesday", ["Monday", "Wednesday"]),
        mc("Which means 'today'?", "Heute", ["Morgen", "Gestern", "Jetzt"], "Heute"),
        tr("Translate: See you tomorrow", "Bis morgen"),
        fb("Complete: Bis ___ (See you tomorrow)", "morgen", ["morgen", "gestern", "heute"], "Bis morgen"),
        sp("Bis morgen", "bis MOR-gen", "See you tomorrow"),
      ]},
      { title: "Politeness", exercises: [
        mc("How do you say 'please'?", "Bitte", ["Danke", "Entschuldigung", "Natürlich"], "Bitte"),
        tr("Translate: Excuse me", "Entschuldigung"),
        fb("Complete: Gern ___ (You're welcome)", "geschehen", ["geschehen", "danke", "bitte"], "Gern geschehen"),
        mt([{ left: "Entschuldigung", right: "Excuse me" }, { left: "Gern geschehen", right: "You're welcome" }, { left: "Natürlich", right: "Of course" }]),
        li("Entschuldigung, bitte.", "What is the speaker saying?", "Excuse me, please", ["Thank you, goodbye", "Where is it?"]),
        mc("Which means 'of course'?", "Natürlich", ["Vielleicht", "Auch", "Noch"], "Natürlich"),
        tr("Translate: Of course", "Natürlich"),
        fb("Complete: Vielen ___ (Thank you very much)", "Dank", ["Dank", "Bitte", "Mal"], "Vielen Dank"),
        sp("Vielen Dank", "FEE-len dahnk", "Thank you very much"),
      ]},
    ],
  },
  {
    title: "Unit 2: Café & Essen", guideText: "Order food and drinks confidently.",
    lessons: [
      { title: "Im Café", exercises: [
        mc("How do you say 'coffee'?", "Kaffee", ["Tee", "Milch", "Wasser"], "Kaffee"),
        fb("Complete: Einen Kaffee, ___ (A coffee, please)", "bitte", ["bitte", "danke", "gern"], "Einen Kaffee, bitte"),
        tr("Translate: A coffee, please", "Einen Kaffee, bitte"),
        mt([{ left: "Kaffee", right: "Coffee" }, { left: "Tee", right: "Tea" }, { left: "Wasser", right: "Water" }]),
        li("Einen Tee mit Zitrone, bitte.", "What is ordered?", "A tea with lemon", ["A coffee with milk", "A glass of water"]),
        mc("Which is 'the bill'?", "Die Rechnung", ["Die Speisekarte", "Der Tisch", "Das Gericht"], "Die Rechnung"),
        tr("Translate: The bill, please", "Die Rechnung, bitte"),
        fb("Complete: Die ___, bitte (The bill, please)", "Rechnung", ["Rechnung", "Speisekarte", "Tisch"], "Die Rechnung"),
        sp("Einen Kaffee, bitte", "EY-nen KAH-fay, BIT-teh", "A coffee, please"),
      ]},
      { title: "Food Words", exercises: [
        mc("What is 'bread' in German?", "Brot", ["Käse", "Reis", "Hähnchen"], "Brot"),
        fb("Complete: Ich mag ___ (I like cheese)", "Käse", ["Käse", "Brot", "Salz"], "Ich mag Käse"),
        tr("Translate: I like bread", "Ich mag Brot"),
        mt([{ left: "Brot", right: "Bread" }, { left: "Käse", right: "Cheese" }, { left: "Hähnchen", right: "Chicken" }]),
        li("Das Hähnchen mit Reis ist lecker.", "What is tasty?", "The chicken with rice", ["The bread with cheese", "The cold water"]),
        mc("Which means 'rice'?", "Reis", ["Brot", "Suppe", "Salat"], "Reis"),
        tr("Translate: The soup is delicious", "Die Suppe ist lecker"),
        fb("Complete: Der Salat ist ___ (The salad is fresh)", "frisch", ["frisch", "kalt", "gut"], "Der Salat ist frisch"),
        sp("Die Suppe ist lecker", "dee ZOOP-eh ist LEK-er", "The soup is delicious"),
      ]},
      { title: "Ordering", exercises: [
        mc("How do you say 'I would like...'?", "Ich möchte", ["Ich will", "Ich habe", "Ich kann"], "Ich möchte"),
        fb("Complete: Ich ___ einen Kaffee (I would like a coffee)", "möchte", ["möchte", "will", "kann"], "Ich möchte einen Kaffee"),
        tr("Translate: What would you like?", "Was möchten Sie?"),
        mt([{ left: "Ich möchte", right: "I would like" }, { left: "Sie möchten", right: "Would you like" }, { left: "Bringen", right: "To bring" }]),
        li("Können Sie mir die Rechnung bringen?", "What is requested?", "Can you bring me the bill?", ["Can you bring me water?", "Can I see the menu?"]),
        mc("Which is 'menu'?", "Die Speisekarte", ["Die Rechnung", "Das Gericht", "Der Tisch"], "Die Speisekarte"),
        tr("Translate: Can I see the menu?", "Kann ich die Speisekarte sehen?"),
        fb("Complete: ___ Sie mir Wasser bringen? (Can you bring me water?)", "Können", ["Können", "Wollen", "Möchten"], "Können Sie mir Wasser bringen?"),
        sp("Können Sie mir die Rechnung bringen?", "KERN-en zee meer dee REKH-noong BRING-en", "Can you bring me the bill?"),
      ]},
      { title: "Meals", exercises: [
        mc("What is 'breakfast'?", "Frühstück", ["Mittagessen", "Abendessen", "Snack"], "Frühstück"),
        fb("Complete: Das ___ ist um acht (Breakfast is at eight)", "Frühstück", ["Frühstück", "Mittagessen", "Abendessen"], "Das Frühstück"),
        tr("Translate: Lunch is at one", "Das Mittagessen ist um eins"),
        mt([{ left: "Frühstück", right: "Breakfast" }, { left: "Mittagessen", right: "Lunch" }, { left: "Abendessen", right: "Dinner" }]),
        li("Das Abendessen ist um neun.", "When is dinner?", "At nine", ["At eight", "At one"]),
        mc("Which means 'dinner'?", "Abendessen", ["Frühstück", "Mittagessen", "Snack"], "Abendessen"),
        tr("Translate: Dinner is at nine", "Das Abendessen ist um neun"),
        fb("Complete: Mittagessen um ___ Uhr (Lunch at one o'clock)", "eins", ["eins", "ein", "zwei"], "um eins Uhr"),
        sp("Das Abendessen ist um neun", "das AH-bent-es-en ist oom noyn", "Dinner is at nine"),
      ]},
    ],
  },
  {
    title: "Unit 3: Reisen", guideText: "Ask for directions and travel smoothly.",
    lessons: [
      { title: "Wo ist...?", exercises: [
        mc("How do you ask 'Where is...?'?", "Wo ist...?", ["Wann ist...?", "Wie ist...?", "Was ist...?"], "Wo ist?"),
        fb("Complete: Wo ist der ___? (Where is the station?)", "Bahnhof", ["Bahnhof", "Hotel", "Park"], "Wo ist der Bahnhof?"),
        tr("Translate: Where is the station?", "Wo ist der Bahnhof?"),
        mt([{ left: "Wo", right: "Where" }, { left: "Wann", right: "When" }, { left: "Wie", right: "How" }]),
        li("Der Bahnhof ist in der Nähe des Hotels.", "Where is the station?", "Near the hotel", ["Far from the hotel", "Next to the park"]),
        mc("Which means 'near'?", "In der Nähe", ["Weit weg", "Hier", "Dort"], "In der Nähe"),
        tr("Translate: The hotel is near here", "Das Hotel ist in der Nähe"),
        fb("Complete: Es ist ___ vom Park (It is far from the park)", "weit weg", ["weit weg", "in der Nähe", "hier"], "Es ist weit weg vom Park"),
        sp("Wo ist der Bahnhof?", "vo ist dair BAHN-hohf", "Where is the station?"),
      ]},
      { title: "Left & Right", exercises: [
        mc("What is 'to the left'?", "Nach links", ["Nach rechts", "Geradeaus", "Zurück"], "Nach links"),
        fb("Complete: Biegen Sie nach ___ ab (Turn right)", "rechts", ["rechts", "links", "geradeaus"], "Biegen Sie nach rechts ab"),
        tr("Translate: Turn left", "Biegen Sie nach links ab"),
        mt([{ left: "Links", right: "Left" }, { left: "Rechts", right: "Right" }, { left: "Geradeaus", right: "Straight ahead" }]),
        li("Gehen Sie zwei Straßen geradeaus.", "What should you do?", "Go straight two streets", ["Turn left at the corner", "Stop here"]),
        mc("Which means 'straight ahead'?", "Geradeaus", ["Links", "Rechts", "In der Nähe"], "Geradeaus"),
        tr("Translate: Go straight ahead", "Gehen Sie geradeaus"),
        fb("Complete: Zwei ___ weiter (Two streets further)", "Straßen", ["Straßen", "Mal", "Tage"], "Zwei Straßen weiter"),
        sp("Gehen Sie geradeaus", "GEH-en zee geh-RAH-deh-ows", "Go straight ahead"),
      ]},
      { title: "At the Hotel", exercises: [
        mc("How do you say 'reservation'?", "Reservierung", ["Zimmer", "Schlüssel", "Rezeption"], "Reservierung"),
        fb("Complete: Ich habe eine ___ (I have a reservation)", "Reservierung", ["Reservierung", "Zimmer", "Schlüssel"], "Ich habe eine Reservierung"),
        tr("Translate: I have a reservation", "Ich habe eine Reservierung"),
        mt([{ left: "Reservierung", right: "Reservation" }, { left: "Zimmer", right: "Room" }, { left: "Schlüssel", right: "Key" }]),
        li("Ihr Zimmer ist im zweiten Stock.", "Where is the room?", "On the second floor", ["On the first floor", "Next to reception"]),
        mc("Which is 'room'?", "Zimmer", ["Reservierung", "Schlüssel", "Stock"], "Zimmer"),
        tr("Translate: Your room is on the second floor", "Ihr Zimmer ist im zweiten Stock"),
        fb("Complete: Der ___ ist an der Rezeption (The key is at reception)", "Schlüssel", ["Schlüssel", "Reservierung", "Zimmer"], "Der Schlüssel"),
        sp("Ich habe eine Reservierung", "eesh HAH-beh EY-neh reh-zer-VEE-roong", "I have a reservation"),
      ]},
      { title: "Getting Around", exercises: [
        mc("What is 'bus' in German?", "Bus", ["Zug", "Flugzeug", "Schiff"], "Bus"),
        fb("Complete: Ich nehme den ___ ins Zentrum (I take the bus downtown)", "Bus", ["Bus", "Zug", "Taxi"], "Ich nehme den Bus"),
        tr("Translate: I take the train", "Ich nehme den Zug"),
        mt([{ left: "Bus", right: "Bus" }, { left: "Zug", right: "Train" }, { left: "Taxi", right: "Taxi" }]),
        li("Der Zug fährt um zehn Uhr ab.", "When does the train leave?", "At ten", ["At nine", "At eleven"]),
        mc("Which means 'train'?", "Zug", ["Bus", "Flugzeug", "U-Bahn"], "Zug"),
        tr("Translate: The train leaves at ten", "Der Zug fährt um zehn Uhr ab"),
        fb("Complete: Das Flugzeug startet am ___ (The plane leaves in the morning)", "Morgen", ["Morgen", "Abend", "Tag"], "am Morgen"),
        sp("Der Zug fährt um zehn Uhr ab", "dair tsook fairt oom tsayn oor ap", "The train leaves at ten"),
      ]},
    ],
  },
];

const COURSE_UNITS: Record<string, typeof SPANISH_UNITS> = {
  spanish: SPANISH_UNITS, french: FRENCH_UNITS, german: GERMAN_UNITS,
};

const LEARNERS = [
  { username: "mia_explores", displayName: "Mia Torres", avatarColor: "#ff4b4b", xp: 2840, weeklyXp: 420, streak: 47, gems: 620 },
  { username: "leo_paris", displayName: "Leo Martin", avatarColor: "#1cb0f6", xp: 2310, weeklyXp: 385, streak: 32, gems: 480 },
  { username: "sofia_r", displayName: "Sofia Reyes", avatarColor: "#ce82ff", xp: 1980, weeklyXp: 340, streak: 28, gems: 410 },
  { username: "noah_k", displayName: "Noah Kim", avatarColor: "#58cc02", xp: 1750, weeklyXp: 295, streak: 21, gems: 350 },
  { username: "ava_l", displayName: "Ava Laurent", avatarColor: "#ffc800", xp: 1520, weeklyXp: 260, streak: 19, gems: 300 },
  { username: "liam_b", displayName: "Liam Becker", avatarColor: "#ff9600", xp: 1340, weeklyXp: 210, streak: 14, gems: 260 },
  { username: "emma_w", displayName: "Emma Wilson", avatarColor: "#14b8a6", xp: 1180, weeklyXp: 180, streak: 12, gems: 220 },
  { username: "lucas_m", displayName: "Lucas Meyer", avatarColor: "#f472b6", xp: 990, weeklyXp: 150, streak: 9, gems: 190 },
  { username: "isabella_g", displayName: "Isabella Garcia", avatarColor: "#ff4b4b", xp: 860, weeklyXp: 120, streak: 8, gems: 160 },
  { username: "ethan_h", displayName: "Ethan Hughes", avatarColor: "#1cb0f6", xp: 720, weeklyXp: 95, streak: 6, gems: 140 },
  { username: "amelia_d", displayName: "Amelia Dubois", avatarColor: "#ce82ff", xp: 610, weeklyXp: 70, streak: 5, gems: 120 },
  { username: "ben_s", displayName: "Ben Schmidt", avatarColor: "#58cc02", xp: 480, weeklyXp: 45, streak: 3, gems: 100 },
  { username: "charlotte_p", displayName: "Charlotte Petit", avatarColor: "#ffc800", xp: 350, weeklyXp: 25, streak: 2, gems: 90 },
  { username: "henry_t", displayName: "Henry Turner", avatarColor: "#ff9600", xp: 210, weeklyXp: 10, streak: 1, gems: 80 },
];

async function upsertCourse(def: (typeof COURSES)[number]) {
  await Course.updateOne(
    { seedKey: `course-${def.slug}` },
    { $setOnInsert: { seedKey: `course-${def.slug}`, slug: def.slug, name: def.name, nativeName: def.nativeName, flagBadge: def.flagBadge, flagColor: def.flagColor, description: def.description, learners: def.learners } },
    { upsert: true },
  );
  return Course.findOne({ seedKey: `course-${def.slug}` }).lean();
}

async function main() {
  await connectDB();
  const dbName = mongoose.connection.db?.databaseName ?? "";
  if (!dbName.endsWith("_ref") || process.env.NODE_ENV === "production") {
    throw new Error(`Refusing to seed unexpected database: ${dbName}`);
  }
  const passwordHash = await bcrypt.hash("Demo1234!", 12);
  const wk = weekKeyOf(new Date());
  const today = dayKeyOf(new Date());

  const courseIds: Record<string, mongoose.Types.ObjectId> = {};
  for (const def of COURSES) {
    const c = await upsertCourse(def);
    courseIds[def.slug] = c!._id as mongoose.Types.ObjectId;
  }

  let lessonCount = 0;
  let exerciseCount = 0;
  const firstSpanishLessons: mongoose.Types.ObjectId[] = [];
  for (const def of COURSES) {
    const units = COURSE_UNITS[def.slug];
    for (let ui = 0; ui < units.length; ui++) {
      const unit = units[ui];
      const unitKey = `unit-${def.slug}-${ui + 1}`;
      await Unit.updateOne(
        { seedKey: unitKey },
        { $setOnInsert: { seedKey: unitKey, courseId: courseIds[def.slug], title: unit.title, guideText: unit.guideText, color: UNIT_COLORS[ui % UNIT_COLORS.length], order: ui + 1 } },
        { upsert: true },
      );
      const unitDoc = await Unit.findOne({ seedKey: unitKey }).lean();
      for (let li = 0; li < unit.lessons.length; li++) {
        const lesson = unit.lessons[li];
        const lessonKey = `lesson-${def.slug}-u${ui + 1}-l${li + 1}`;
        const globalOrder = ui * 10 + li + 1;
        await Lesson.updateOne(
          { seedKey: lessonKey },
          { $setOnInsert: { seedKey: lessonKey, unitId: unitDoc!._id, courseId: courseIds[def.slug], title: lesson.title, order: globalOrder } },
          { upsert: true },
        );
        const lessonDoc = await Lesson.findOne({ seedKey: lessonKey }).lean();
        lessonCount += 1;
        if (def.slug === "spanish" && ui === 0 && li < 2) firstSpanishLessons.push(lessonDoc!._id as mongoose.Types.ObjectId);
        for (let ei = 0; ei < lesson.exercises.length; ei++) {
          const ex = lesson.exercises[ei];
          const exKey = `${lessonKey}-ex${ei + 1}`;
          await Exercise.updateOne(
            { seedKey: exKey },
            {
              $setOnInsert: {
                seedKey: exKey, lessonId: lessonDoc!._id, type: ex.type, prompt: ex.prompt,
                promptTranslation: ex.promptTranslation ?? "", options: ex.options ?? [],
                correctAnswer: ex.correctAnswer, pairs: ex.pairs ?? [], transcript: ex.transcript ?? "",
                targetPhrase: ex.targetPhrase ?? "", pronunciationHint: ex.pronunciationHint ?? "", order: ei + 1,
              },
            },
            { upsert: true },
          );
          exerciseCount += 1;
        }
      }
    }
  }

  for (const l of LEARNERS) {
    await User.updateOne(
      { seedKey: `learner-${l.username}` },
      {
        $setOnInsert: {
          seedKey: `learner-${l.username}`, email: `${l.username}@example.test`, username: l.username,
          displayName: l.displayName, passwordHash, avatarColor: l.avatarColor,
          xp: l.xp, weeklyXp: l.weeklyXp, weekKey: wk, gems: l.gems, hearts: 5,
          streak: l.streak, streakFreezes: 1, lastLessonDay: today,
          lessonsCompleted: Math.floor(l.xp / 18), totalCorrect: Math.floor(l.xp / 2.4), totalAnswered: Math.floor(l.xp / 2.2),
          dailyGoal: 20, soundEnabled: true, activeCourseId: courseIds.spanish,
        },
      },
      { upsert: true },
    );
  }

  await User.updateOne(
    { seedKey: "demo-user" },
    {
      $setOnInsert: {
        seedKey: "demo-user", email: "demo@lingua.test", username: "demo_learner", displayName: "Demo Learner",
        passwordHash, avatarColor: "#58cc02", xp: 64, weeklyXp: 64, weekKey: wk, gems: 140, hearts: 4,
        streak: 3, streakFreezes: 1, lastLessonDay: today, lessonsCompleted: 1,
        totalCorrect: 30, totalAnswered: 34, dailyGoal: 10, soundEnabled: true,
        activeCourseId: courseIds.spanish,
      },
    },
    { upsert: true },
  );
  const demo = await User.findOne({ seedKey: "demo-user" }).lean();
  if (demo && firstSpanishLessons[0]) {
    await LessonProgress.updateOne(
      { userId: demo._id, lessonId: firstSpanishLessons[0] },
      { $set: { completed: true, crownLevel: 1, bestAccuracy: 88, completions: 1 } },
      { upsert: true },
    );
  }

  const [cCount, uCount, lCount, eCount, userCount] = await Promise.all([
    Course.countDocuments(), Unit.countDocuments(), Lesson.countDocuments(), Exercise.countDocuments(), User.countDocuments(),
  ]);
  console.log("Seed complete:");
  console.log(`  courses: ${cCount}`);
  console.log(`  units: ${uCount}`);
  console.log(`  lessons: ${lCount} (seeded ${lessonCount})`);
  console.log(`  exercises: ${eCount} (seeded ${exerciseCount})`);
  console.log(`  users: ${userCount} (14 learners + demo)`);
  console.log("Demo account: demo@lingua.test / Demo1234!");
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
