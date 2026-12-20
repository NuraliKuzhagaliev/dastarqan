/** The page's own text. The wallets speak the language of Zingo PC's translations. */
const en = {
  title: "Split the bill. Prove it’s you.",
  lead: "Ask friends for money by Zcash Name. They see that it is really you and pay right there, and nobody else learns that there was a dinner.",
  start: "Set the table",
  openWallets: "Open the wallets",
  simulated:
    "The network and the coins on this page are simulated. The wallets, the cards and the proofs are the code of our Zingo PC fork.",
  sections: "Sections",
  navCard: "The card",
  navWallets: "Wallets",
  navTestnet: "On testnet",

  pay: "Pay",
  paid: "Paid",
  onItsWay: "On its way",
  unchecked: "Not checked yet",
  isAliya: "Proven: aliya.zcash",
  notAliya: "Not proven to be aliya.zcash",
  collected: (received: string, asked: string) => `${received} of ${asked} TAZ`,
  emptyTable: "Nobody has been asked yet",

  failed: "That did not work. Please try again.",
  noRegistry: "The name registry is off, so Aliya's name cannot be checked and no table can be set.",

  scenes: "What can happen",
  dinner: {
    title: "Aliya splits a dinner",
    hint: "One transaction carries a private request to each guest. Pay for Bolat and Dana right at the table.",
  },
  scam: {
    title: "Mallory pretends to be Aliya",
    hint: "A request in Aliya's name, but without Aliya's key. Bolat is warned, and there is nothing to click.",
  },
  forge: {
    title: "Bolat forges a letter",
    hint: "He can make a proof as good as Aliya's. That is why he can trust hers, and can never use it against her.",
  },
  registry: {
    title: "The name registry goes down",
    hint: "Nobody is called proven while names cannot be checked. No card is lost.",
  },
  registryBack: {
    title: "Bring the registry back",
    hint: "The same cards are checked again, and the proven ones turn green.",
  },

  forgeTitle: "Two letters “from Aliya to Bolat”. Bolat wrote one of them himself.",
  forBolat: "Passes Bolat's check",
  forDana: "Passes if he shows it to Dana",
  yes: "yes",
  no: "no",
  forgeEnd:
    "Both pass, and nobody but the two of them can tell whose is whose. To Dana neither proves anything, so the conversation stays private even from its own reader.",

  lensTitle: "One memo, three pairs of eyes",
  lensLead:
    "A card is an ordinary shielded memo of 512 bytes with a proof in its last line. What it says depends on who reads it.",
  readers: { world: "Anybody on the chain", bolat: "Bolat, who was asked", dana: "Dana, if Bolat shows her" },
  lensWorld: "Encrypted. Not even the sender or the amount can be seen. (Random bytes stand in for it here.)",
  lensBolat: "Proven: aliya.zcash. Only she or Bolat could have written it, and Bolat knows that he did not.",
  lensDana: "Proves nothing to Dana: Bolat holds a key that could have made the very same proof.",

  walletsTitle: "The real screens",
  walletsLead:
    "Three wallets with the screens of Zingo PC. Whatever happens at the table happens in them, and the other way round.",
  roles: { aliya: "asks for money", bolat: "has a Zcash Name", dana: "no name, known as a contact" },

  testnetTitle: "It has already fed three people",
  testnetLead:
    "Alice, Bob and Carol settled a dinner on Zcash testnet, in our fork of Zingo PC and over the Nym mixnet. Then Alice registered a name and asked again, under it.",
  testnet: {
    firstAsked: "Alice asks both guests at once",
    bobPaid: "Bob pays",
    carolPaid: "Carol pays, and the table is full",
    name: "The registry records aliyadastarqan.zcash",
    asked: "Alice asks both guests under that name",
    paid: "Carol sees the name proven, and pays",
  },
  testnetImage: "Zingo PC on testnet: a request proven to come from aliyadastarqan.zcash, with a Pay button",

  foot: "New cryptography that nobody has audited yet: testnet only.",
  credits:
    "Built into a fork of Zingo PC by Zingo Labs (MIT). The beams, the running numbers and the decoding text are adapted from Magic UI (MIT).",
};

export type Words = typeof en;

const ru: Words = {
  title: "Разделите счёт. Докажите, что это вы.",
  lead: "Попросите друзей скинуться по имени Zcash. Они увидят, что просите именно вы, и сразу заплатят, а никто другой не узнает, что был ужин.",
  start: "Накрыть стол",
  openWallets: "Открыть кошельки",
  simulated:
    "Сеть и монеты на этой странице ненастоящие. Кошельки, карточки и доказательства — тот же код, что в нашем форке Zingo PC.",
  sections: "Разделы",
  navCard: "Карточка",
  navWallets: "Кошельки",
  navTestnet: "В testnet",

  pay: "Заплатить",
  paid: "Заплачено",
  onItsWay: "В пути",
  unchecked: "Ещё не проверено",
  isAliya: "Доказано: aliya.zcash",
  notAliya: "Не доказано, что это aliya.zcash",
  collected: (received, asked) => `${received} из ${asked} TAZ`,
  emptyTable: "Пока никого не просили",

  failed: "Не получилось. Попробуйте ещё раз.",
  noRegistry: "Реестр имён выключен: имя Алии не проверить, поэтому стол не накрыть.",

  scenes: "Что может случиться",
  dinner: {
    title: "Алия делит счёт за ужин",
    hint: "Одна транзакция несёт приватную просьбу каждому гостю. Заплатите за Болата и Дану прямо за столом.",
  },
  scam: {
    title: "Мэллори притворяется Алиёй",
    hint: "Просьба от имени Алии, но без её ключа. Болат видит предупреждение, а нажимать ему нечего.",
  },
  forge: {
    title: "Болат подделывает письмо",
    hint: "Он может сделать такое же доказательство. Поэтому он верит Алии, но не может использовать это против неё.",
  },
  registry: {
    title: "Реестр имён не отвечает",
    hint: "Пока имена не проверить, никто не считается доказанным. Ни одна карточка не теряется.",
  },
  registryBack: {
    title: "Вернуть реестр имён",
    hint: "Те же карточки проверятся снова, и доказанные станут зелёными.",
  },

  forgeTitle: "Два письма «от Алии Болату». Одно из них Болат написал сам.",
  forBolat: "Проходит проверку у Болата",
  forDana: "Проходит, если показать Дане",
  yes: "да",
  no: "нет",
  forgeEnd:
    "Проходят оба, и никто, кроме них двоих, не скажет, какое чьё. Дане не доказывает ничего ни одно, поэтому разговор остаётся приватным даже от своего читателя.",

  lensTitle: "Одно сообщение, три взгляда",
  lensLead:
    "Карточка — обычное защищённое сообщение Zcash на 512 байт с доказательством в последней строке. Что оно скажет, зависит от того, кто читает.",
  readers: {
    world: "Любой, кто смотрит на блокчейн",
    bolat: "Болат, которого просят",
    dana: "Дана, если Болат покажет",
  },
  lensWorld: "Зашифровано. Не видно даже отправителя и суммы. (Здесь вместо шифра случайные байты.)",
  lensBolat: "Доказано: aliya.zcash. Написать это могли только она или Болат, а Болат знает, что писал не он.",
  lensDana: "Дане это ничего не доказывает: у Болата есть ключ, которым можно сделать точно такое же доказательство.",

  walletsTitle: "Настоящие экраны",
  walletsLead: "Три кошелька с экранами Zingo PC. Всё, что происходит за столом, происходит и в них, и наоборот.",
  roles: { aliya: "просит деньги", bolat: "есть имя Zcash", dana: "без имени, в контактах" },

  testnetTitle: "Троих этот стол уже накормил",
  testnetLead:
    "Alice, Bob и Carol рассчитались за ужин в тестовой сети Zcash: в нашем форке Zingo PC и через сеть Nym. Потом Alice зарегистрировала имя и попросила снова, уже под ним.",
  testnet: {
    firstAsked: "Alice просит сразу двух гостей",
    bobPaid: "Bob платит",
    carolPaid: "Carol платит, стол закрыт",
    name: "Реестр записал имя aliyadastarqan.zcash",
    asked: "Alice просит двух гостей под этим именем",
    paid: "Carol видит доказанное имя и платит",
  },
  testnetImage: "Zingo PC в тестовой сети: доказанная просьба от aliyadastarqan.zcash с кнопкой «Заплатить»",

  foot: "Криптография новая, и аудита у неё пока не было: только для тестовой сети.",
  credits:
    "Встроено в форк Zingo PC от Zingo Labs (MIT). Лучи, бегущие числа и расшифровка текста переделаны из Magic UI (MIT).",
};

export const WORDS = { en, ru };
export type Language = keyof typeof WORDS;
