import type { Module } from './types';

/**
 * Contenu embarqué : il sert de démo et de contenu hors ligne par défaut.
 * Le contenu à jour vient de Supabase (tables modules, lessons, quiz_questions) et remplace celui-ci.
 * La version darija est écrite en lettres latines ; elle doit être relue par un locuteur natif avant publication.
 */
export const MODULES: Module[] = [
  {
    id: 'm1',
    position: 1,
    isFree: true,
    title: { fr: 'Les bases', darija: 'Lassas' },
    summary: {
      fr: 'Action, obligation, OPCVM, dividende',
      darija: 'Action, obligation, OPCVM w dividende',
    },
    lessons: [
      {
        id: 'm1l1',
        moduleId: 'm1',
        position: 1,
        durationMin: 4,
        content: {
          fr: {
            title: "Qu'est-ce qu'une action ?",
            blocks: [
              {
                type: 'text',
                text: "Une action est une part du capital d'une entreprise. En l'achetant, vous devenez actionnaire : copropriétaire d'une petite partie de la société.",
              },
              {
                type: 'diagram',
                title: 'Ce que vous apporte une action',
                items: ['Un droit de vote en assemblée générale', 'Un dividende éventuel', 'Une plus-value ou une moins-value'],
              },
              {
                type: 'callout',
                title: 'Exemple fictif',
                text: "L'entreprise « Atlas Ciments » est divisée en 1 000 000 d'actions. Avec 100 actions, vous détenez 0,01 % de la société.",
              },
              {
                type: 'text',
                text: "Le prix d'une action, son cours, varie chaque jour selon l'offre et la demande à la Bourse de Casablanca. Il peut monter comme baisser : le capital investi n'est pas garanti.",
              },
              {
                type: 'keypoints',
                items: ['Action = part du capital', 'Actionnaire = copropriétaire', 'Le cours varie, le capital n’est pas garanti'],
              },
            ],
          },
          darija: {
            title: "Achnou hiya l'action ?",
            blocks: [
              {
                type: 'text',
                text: "L'action hiya joz' sghir men ras l-mal dyal chi charika. Ila chritiha, katwelli actionnaire : ya3ni cherik f wa7ed l-joz' sghir men dik charika.",
              },
              {
                type: 'diagram',
                title: "Achnou kat3tik l'action",
                items: ["L-7a9 f t-tasswit f l'assemblée générale", 'Dividende ila t9rrer', 'Rb7 wla khssara f t-taman'],
              },
              {
                type: 'callout',
                title: 'Mital (machi 7a9i9i)',
                text: "Charika « Atlas Ciments » m9ssoma 3la 1 000 000 action. Ila 3ndek 100 action, rak cherik b 0,01 % men charika.",
              },
              {
                type: 'text',
                text: "T-taman dyal l'action, smitou le cours, kaytbeddel kol nhar 3la 7ssab l-3ard w t-talab f Bourse de Casablanca. Y9der ytla3 w y9der yhbet : l-flouss li stathmerti machi madmouna.",
              },
              {
                type: 'keypoints',
                items: ['Action = joz’ men ras l-mal', 'Actionnaire = cherik', 'Le cours kaytbeddel, l-flouss machi madmouna'],
              },
            ],
          },
        },
      },
      {
        id: 'm1l2',
        moduleId: 'm1',
        position: 2,
        durationMin: 4,
        content: {
          fr: {
            title: 'Obligations et OPCVM',
            blocks: [
              {
                type: 'text',
                text: "Une obligation est un prêt que vous accordez à un État ou à une entreprise. En échange, l'emprunteur vous verse des intérêts (le coupon) et vous rembourse à une date fixée, l'échéance.",
              },
              {
                type: 'diagram',
                title: 'Action ou obligation ?',
                items: ['Action : vous êtes propriétaire', 'Obligation : vous êtes prêteur', 'L’obligation est en général moins risquée, mais rapporte souvent moins'],
              },
              {
                type: 'text',
                text: "Un OPCVM (Organisme de Placement Collectif en Valeurs Mobilières) regroupe l'épargne de nombreux investisseurs. Un gérant professionnel l'investit dans un portefeuille diversifié d'actions, d'obligations ou de placements monétaires.",
              },
              {
                type: 'callout',
                title: 'À retenir',
                text: "Au Maroc, les OPCVM sont agréés et contrôlés par l'AMMC. Avant d'investir, lisez le prospectus : il indique la politique d'investissement, les frais et le niveau de risque.",
              },
              { type: 'source', text: "Source : AMMC, « Guide de l'investisseur » consacré aux OPCVM." },
            ],
          },
          darija: {
            title: 'Les obligations w les OPCVM',
            blocks: [
              {
                type: 'text',
                text: "L'obligation hiya sl3a kat3ti fiha flousek kriddi l d-dawla wla l chi charika. F l-mo9abil, kat3tik l-fayda (le coupon) w katrje3 lik l-flouss f wa7ed t-tarikh m3rouf, l'échéance.",
              },
              {
                type: 'diagram',
                title: 'Action wla obligation ?',
                items: ['Action : nta mol l-joz’', 'Obligation : nta li sellefti', 'L’obligation ghaliban 9ell risque, walakin rb7ha 9ell'],
              },
              {
                type: 'text',
                text: "L'OPCVM kayjme3 t-tawfir dyal bzaf d n-nass. Wa7ed l-gérant professionnel kaystathmerhoum f portefeuille metnawe3 : actions, obligations wla placements monétaires.",
              },
              {
                type: 'callout',
                title: 'Khassek t39el',
                text: "F l-Maghrib, l-AMMC hiya li kat3ti l-agrément l les OPCVM w kat-ra9ebhoum. 9bel ma tstathmer, 9ra le prospectus : fih l-frais w daraja dyal r-risque.",
              },
              { type: 'source', text: "L-masdar : AMMC, « Guide de l'investisseur » 3la les OPCVM." },
            ],
          },
        },
      },
      {
        id: 'm1l3',
        moduleId: 'm1',
        position: 3,
        durationMin: 3,
        content: {
          fr: {
            title: 'Le dividende',
            blocks: [
              {
                type: 'text',
                text: "Le dividende est la part du bénéfice qu'une société décide de verser à ses actionnaires. Il est voté chaque année en assemblée générale.",
              },
              {
                type: 'callout',
                title: 'Jamais garanti',
                text: "Une société peut réduire ou supprimer son dividende, par exemple si ses bénéfices baissent ou si elle préfère investir.",
              },
              {
                type: 'diagram',
                title: 'Le calendrier d’un dividende',
                items: ['Vote en assemblée générale', 'Date de détachement : le cours baisse d’autant', 'Date de paiement sur votre compte titres'],
              },
              {
                type: 'text',
                text: "Le rendement du dividende se calcule ainsi : dividende annuel ÷ cours de l'action. Un rendement très élevé doit attirer votre attention : il peut cacher une société en difficulté.",
              },
            ],
          },
          darija: {
            title: 'Le dividende',
            blocks: [
              {
                type: 'text',
                text: "Le dividende howa joz' men r-rb7 li charika kat9errer t3tih l les actionnaires. Kayt9rrer kol 3am f l'assemblée générale.",
              },
              {
                type: 'callout',
                title: 'Machi madmoun',
                text: "Charika t9der t9ess wla t7ayed le dividende, b7al ila n9ass r-rb7 dyalha wla bghat tstathmer.",
              },
              {
                type: 'diagram',
                title: 'L-wa9t dyal le dividende',
                items: ['T-tasswit f l’assemblée générale', 'Nhar d détachement : le cours kayhbet b 9ed le dividende', 'Nhar l-khlass f compte titres dyalek'],
              },
              {
                type: 'text',
                text: "Le rendement dyal le dividende : le dividende dyal l-3am ÷ le cours. Ila kan rendement kbir bzaf, rd belek : y9der ykoun charika 3ndha mochkil.",
              },
            ],
          },
        },
      },
    ],
    quiz: [
      {
        id: 'm1q1',
        question: { fr: 'Que représente une action ?', darija: "Achnou hiya l'action ?" },
        options: {
          fr: ['Un prêt à une entreprise', "Une part du capital d'une entreprise", 'Un compte d’épargne', 'Une taxe boursière'],
          darija: ['Kridi l charika', 'Joz’ men ras l-mal dyal charika', 'Compte d’épargne', 'Dariba dyal l-bourse'],
        },
        correctIndex: 1,
        explanation: {
          fr: "L'action est une part du capital : l'actionnaire est copropriétaire de la société.",
          darija: "L'action hiya joz' men ras l-mal : l'actionnaire cherik f charika.",
        },
      },
      {
        id: 'm1q2',
        question: { fr: 'Que représente un dividende ?', darija: 'Achnou howa le dividende ?' },
        options: {
          fr: ['Les frais payés à la société de bourse', 'Une part du bénéfice versée aux actionnaires', 'Un prêt accordé par l’État', 'Le prix d’une action à l’ouverture'],
          darija: ['L-frais dyal la société de bourse', 'Joz’ men r-rb7 kaytkhless l les actionnaires', 'Kridi men d-dawla', 'T-taman dyal l’action f s-sbah'],
        },
        correctIndex: 1,
        explanation: {
          fr: "Le dividende est la part du bénéfice qu'une société peut décider de verser. Il n'est jamais garanti.",
          darija: 'Le dividende joz’ men r-rb7 li charika t9der t3tih. Machi madmoun.',
        },
      },
      {
        id: 'm1q3',
        question: { fr: 'Avec une obligation, vous êtes…', darija: 'Ila chriti obligation, nta…' },
        options: {
          fr: ['Propriétaire de l’entreprise', 'Prêteur', 'Gérant de fonds', 'Régulateur'],
          darija: ['Mol charika', 'Li sellef l-flouss', 'Gérant', 'Régulateur'],
        },
        correctIndex: 1,
        explanation: {
          fr: "L'obligation est un prêt : vous recevez des intérêts et êtes remboursé à l'échéance.",
          darija: "L'obligation kridi : katched l-fayda w katrje3 lik l-flouss f l'échéance.",
        },
      },
      {
        id: 'm1q4',
        question: { fr: 'Qui agrée et contrôle les OPCVM au Maroc ?', darija: 'Chkoun li kayra9eb les OPCVM f l-Maghrib ?' },
        options: {
          fr: ['Maroclear', 'L’AMMC', 'La Bourse de Casablanca', 'Les banques'],
          darija: ['Maroclear', 'L’AMMC', 'Bourse de Casablanca', 'L-bankat'],
        },
        correctIndex: 1,
        explanation: {
          fr: "L'AMMC, le régulateur du marché des capitaux, agrée et contrôle les OPCVM.",
          darija: "L'AMMC, li hiya r-régulateur, kat3ti l-agrément w kat-ra9eb les OPCVM.",
        },
      },
      {
        id: 'm1q5',
        question: { fr: 'Le capital investi en actions est-il garanti ?', darija: 'Wach l-flouss li f les actions madmouna ?' },
        options: {
          fr: ['Oui, toujours', 'Oui, par l’État', 'Non, le cours peut baisser', 'Oui, après un an'],
          darija: ['Iyeh, dima', 'Iyeh, d-dawla katdmenhoum', 'La, le cours y9der yhbet', 'Iyeh, men ba3d 3am'],
        },
        correctIndex: 2,
        explanation: {
          fr: 'Le cours d’une action peut baisser : vous pouvez perdre une partie de votre capital.',
          darija: 'Le cours y9der yhbet : t9der tkhser joz’ men flousek.',
        },
      },
    ],
  },
  {
    id: 'm2',
    position: 2,
    isFree: true,
    title: { fr: "L'écosystème marocain", darija: 'Les acteurs f l-Maghrib' },
    summary: {
      fr: 'Bourse de Casablanca, AMMC, Maroclear, sociétés de bourse, Bank Al-Maghrib',
      darija: 'Bourse de Casablanca, AMMC, Maroclear, sociétés de bourse, Bank Al-Maghrib',
    },
    lessons: [
      {
        id: 'm2l1',
        moduleId: 'm2',
        position: 1,
        durationMin: 4,
        content: {
          fr: {
            title: 'La Bourse de Casablanca et l’AMMC',
            blocks: [
              {
                type: 'text',
                text: "La Bourse de Casablanca est le marché où s'échangent les actions et obligations des sociétés cotées au Maroc. Elle organise les séances de cotation et publie les cours et les indices, comme le MASI.",
              },
              {
                type: 'text',
                text: "L'AMMC (Autorité Marocaine du Marché des Capitaux) est le régulateur. Elle veille à la protection de l'épargne, à l'information des investisseurs et au bon fonctionnement du marché.",
              },
              {
                type: 'callout',
                title: 'Le bon réflexe',
                text: "Avant de confier votre argent à un intermédiaire, vérifiez qu'il est agréé sur le site de l'AMMC. Une offre non agréée est un signal d'arnaque.",
              },
              { type: 'source', text: 'Sources : casablanca-bourse.com, ammc.ma.' },
            ],
          },
          darija: {
            title: "La Bourse de Casablanca w l'AMMC",
            blocks: [
              {
                type: 'text',
                text: "La Bourse de Casablanca hiya s-sou9 fin katbadlo les actions w les obligations dyal charikat li cotées f l-Maghrib. Hiya li kat-nadem les séances w katnecher les cours w les indices b7al le MASI.",
              },
              {
                type: 'text',
                text: "L'AMMC hiya r-régulateur. Khdmtha t7mi t-tawfir dyal n-nass, w t-t2ekked anna l-ma3loumat wadha w s-sou9 khdam mzyan.",
              },
              {
                type: 'callout',
                title: 'Dir had r-réflexe',
                text: "9bel ma t3ti flousek l chi wa7ed, t2ekked bli 3ndou l-agrément f site dyal l'AMMC. Ila ma3ndouch, rah 9ad tkoun arnaque.",
              },
              { type: 'source', text: 'L-masadir : casablanca-bourse.com, ammc.ma.' },
            ],
          },
        },
      },
      {
        id: 'm2l2',
        moduleId: 'm2',
        position: 2,
        durationMin: 4,
        content: {
          fr: {
            title: 'Sociétés de bourse et Maroclear',
            blocks: [
              {
                type: 'text',
                text: "Pour acheter ou vendre des actions, vous passez par une société de bourse, seul intermédiaire habilité à exécuter vos ordres en Bourse. Beaucoup de banques vous y donnent accès via leur filiale.",
              },
              {
                type: 'text',
                text: "Vos titres sont conservés sur un compte titres, tenu par votre banque ou votre société de bourse. Maroclear, le dépositaire central, enregistre l'ensemble des titres et assure le règlement-livraison des opérations.",
              },
              {
                type: 'diagram',
                title: 'Le chemin d’un ordre',
                items: ['Vous passez l’ordre', 'La société de bourse l’exécute en Bourse', 'Maroclear enregistre le transfert des titres'],
              },
            ],
          },
          darija: {
            title: 'Les sociétés de bourse w Maroclear',
            blocks: [
              {
                type: 'text',
                text: "Bach techri wla tbi3 les actions, khassek tdouz 3la société de bourse : hiya wa7dha li 3ndha l-7a9 tnaffed les ordres f l-bourse. Bzaf d l-bankat kay3tiwk l-accès 3la triq filiale dyalhoum.",
              },
              {
                type: 'text',
                text: "Les titres dyalek kaykounou f compte titres 3nd l-banka wla la société de bourse. Maroclear, howa le dépositaire central, kaysejjel ga3 les titres w kaydmen anna l-3amaliyat tkemmlou.",
              },
              {
                type: 'diagram',
                title: "T-triq dyal l'ordre",
                items: ["Nta kat3ti l'ordre", 'La société de bourse katnafdou f l-bourse', 'Maroclear kaysejjel les titres'],
              },
            ],
          },
        },
      },
      {
        id: 'm2l3',
        moduleId: 'm2',
        position: 3,
        durationMin: 3,
        content: {
          fr: {
            title: 'Bank Al-Maghrib et les taux',
            blocks: [
              {
                type: 'text',
                text: "Bank Al-Maghrib est la banque centrale du Maroc. Elle conduit la politique monétaire et fixe notamment le taux directeur, qui influence le coût du crédit dans tout le pays.",
              },
              {
                type: 'callout',
                title: 'Pourquoi c’est important en Bourse',
                text: "Quand les taux baissent, les placements sans risque rapportent moins et les actions peuvent devenir plus attractives. Quand ils montent, c'est souvent l'inverse. Ce n'est pas une règle automatique.",
              },
              {
                type: 'keypoints',
                items: ['Bourse de Casablanca : le marché', 'AMMC : le régulateur', 'Sociétés de bourse : les intermédiaires', 'Maroclear : le dépositaire central', 'Bank Al-Maghrib : la banque centrale'],
              },
            ],
          },
          darija: {
            title: 'Bank Al-Maghrib w les taux',
            blocks: [
              {
                type: 'text',
                text: "Bank Al-Maghrib hiya l-banka l-markazia dyal l-Maghrib. Hiya li kat-dir s-siyassa n-na9dia w kat7edded le taux directeur, li kayaththar 3la taman l-kridi f l-blad kamla.",
              },
              {
                type: 'callout',
                title: '3lach mohim f l-bourse',
                text: "Mli kayhbet le taux, les placements bla risque kayrb7o 9ell, w les actions y9dro ywlliw mgharrin ktar. Mli kaytla3, ghaliban l-3aks. Walakin machi 9a3ida dima.",
              },
              {
                type: 'keypoints',
                items: ['Bourse de Casablanca : s-sou9', 'AMMC : r-régulateur', 'Sociétés de bourse : l-wassita', 'Maroclear : le dépositaire central', 'Bank Al-Maghrib : l-banka l-markazia'],
              },
            ],
          },
        },
      },
    ],
    quiz: [
      {
        id: 'm2q1',
        question: { fr: 'Qui est le régulateur du marché des capitaux au Maroc ?', darija: 'Chkoun r-régulateur dyal s-sou9 f l-Maghrib ?' },
        options: {
          fr: ['Bank Al-Maghrib', 'L’AMMC', 'Maroclear', 'Le ministère du Commerce'],
          darija: ['Bank Al-Maghrib', 'L’AMMC', 'Maroclear', 'Wizarat t-tijara'],
        },
        correctIndex: 1,
        explanation: { fr: "L'AMMC est l'Autorité Marocaine du Marché des Capitaux.", darija: "L'AMMC hiya r-régulateur." },
      },
      {
        id: 'm2q2',
        question: { fr: 'Qui exécute vos ordres en Bourse ?', darija: "Chkoun li kaynaffed l'ordre dyalek ?" },
        options: {
          fr: ['Une société de bourse', 'Maroclear', 'L’AMMC', 'Bank Al-Maghrib'],
          darija: ['Société de bourse', 'Maroclear', 'L’AMMC', 'Bank Al-Maghrib'],
        },
        correctIndex: 0,
        explanation: { fr: 'Seules les sociétés de bourse sont habilitées à exécuter les ordres.', darija: 'Ghir les sociétés de bourse li 3ndhoum l-7a9.' },
      },
      {
        id: 'm2q3',
        question: { fr: 'Quel est le rôle de Maroclear ?', darija: 'Achnou khdma dyal Maroclear ?' },
        options: {
          fr: ['Fixer le taux directeur', 'Dépositaire central des titres', 'Conseiller les investisseurs', 'Publier le MASI'],
          darija: ['Y7edded le taux directeur', 'Dépositaire central dyal les titres', 'Ynse7 n-nass', 'Ynecher le MASI'],
        },
        correctIndex: 1,
        explanation: { fr: 'Maroclear enregistre les titres et assure le règlement-livraison.', darija: 'Maroclear kaysejjel les titres.' },
      },
      {
        id: 'm2q4',
        question: { fr: 'Que fixe Bank Al-Maghrib ?', darija: 'Achnou kat7edded Bank Al-Maghrib ?' },
        options: {
          fr: ['Le cours des actions', 'Le taux directeur', 'Les frais de courtage', 'Les dividendes'],
          darija: ['Le cours dyal les actions', 'Le taux directeur', 'Les frais', 'Les dividendes'],
        },
        correctIndex: 1,
        explanation: { fr: 'La banque centrale fixe le taux directeur.', darija: 'L-banka l-markazia kat7edded le taux directeur.' },
      },
      {
        id: 'm2q5',
        question: { fr: 'Une offre d’investissement non agréée par l’AMMC est…', darija: "Offre ma3ndhach l-agrément dyal l'AMMC…" },
        options: {
          fr: ['Une bonne affaire', 'Un signal d’arnaque', 'Obligatoire pour les MRE', 'Garantie par l’État'],
          darija: ['Fersa mzyana', 'Rah 9ad tkoun arnaque', 'Wajiba 3la MRE', 'D-dawla katdmenha'],
        },
        correctIndex: 1,
        explanation: { fr: "Vérifiez toujours l'agrément d'un intermédiaire sur le site de l'AMMC.", darija: "Dima t2ekked men l-agrément f site dyal l'AMMC." },
      },
    ],
  },
  ...(
    [
      ['m3', 3, true, 'Les indices', "MASI, MASI 20 et les grands secteurs cotés"],
      ['m4', 4, false, 'Comment investir', 'Compte titres, ordres au marché et à cours limité, frais'],
      ['m5', 5, false, 'Fiscalité au Maroc', 'Plus-values, dividendes, PEA (à valider par un expert)'],
      ['m6', 6, false, 'Analyse', 'Fondamentale (bilan, PER) et technique (supports, tendances)'],
      ['m7', 7, false, 'Gestion du risque', 'Diversification, horizon de placement, arnaques'],
      ['m8', 8, false, 'Finance participative', 'Investissement conforme à la charia (à valider par un expert)'],
    ] as const
  ).map(([id, position, isFree, title, summary]) => ({
    id,
    position,
    isFree,
    title: { fr: title, darija: title },
    summary: { fr: summary, darija: summary },
    needsExpertReview: id === 'm5' || id === 'm8',
    lessons: [],
    quiz: [],
  })),
];

export const FREE_MODULE_COUNT = 3;
