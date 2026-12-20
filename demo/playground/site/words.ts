/** The page's own text. The wallets speak the language of Zingo PC's translations. */
const en = {
  title: "Split the bill. Prove it’s you.",
  lead: "Ask friends for money by Zcash Name. They see that it is really you and pay right there, and nobody else learns that there was a dinner.",
  simulated:
    "The network and the coins on this page are simulated. The screens, the cards and the proofs are the code of our Zingo PC fork.",
  navTestnet: "On testnet",

  whatItDoes: "What Dastarqan does",
  done: "done",
  next: "Next",
  startAgain: "Start again",
  failed: "That did not work. Please try again.",
  wallet: "Wallet",
  wallets: "Wallets",
  walletsNote: "Working screens of Zingo PC, in this page's colours.",
  people: { aliya: "Aliya", bolat: "Bolat", dana: "Dana", mallory: "Mallory" },

  tasks: {
    split: {
      title: "Split a bill",
      note: "A private request to each guest",
      before:
        "Aliya paid for dinner and wants the shares back. Press the button to ask Bolat and Dana, or do it by hand: “Split a bill” in her wallet.",
      after:
        "The request is out, everybody's in one transaction. The guest's wallet has already checked that aliya.zcash is really the one who asks.",
    },
    pay: {
      title: "Pay a friend",
      note: "Right from the request",
      before:
        "The request already holds the address and the sum. Pay here, at the table, or with the Pay button in the guest's wallet.",
      after: "Everybody has paid. Aliya's wallet put the table together from the messages inside the payments.",
    },
    caller: {
      title: "See who is asking",
      note: "A scammer under a friend's name",
      before:
        "Mallory will write to Bolat in Aliya's name: “Taxi home, please hurry”. The name is the same, but Mallory does not have Aliya's key.",
      after: "Bolat's wallet says that the name is not proven. The sum is crossed out, and there is no Pay button.",
    },
    message: {
      title: "Sign a message",
      note: "The reader knows who wrote it",
      before:
        "Aliya writes to Bolat and proves that it is her. To send words of your own, press “Signed message” in her wallet.",
      after: "The message is in Bolat's wallet, marked as proven to come from aliya.zcash.",
    },
    eyes: {
      title: "See who can read it",
      note: "The chain, Bolat and Dana",
      before: "A request is an ordinary shielded memo of Zcash. Choose a reader to see what it tells them.",
      after: "",
    },
    secret: {
      title: "Keep it between two",
      note: "The proof is for the reader alone",
      before:
        "Bolat wrote one of these two letters “from Aliya” himself. Both pass his check, and neither proves anything to Dana. So Bolat can trust Aliya, and can never use her letters against her.",
      after: "",
    },
    outage: {
      title: "Survive an outage",
      note: "When names cannot be checked",
      before:
        "Names are checked against the Zcash Names registry. Switch it off and see what Bolat's wallet does with a request.",
      after: "The registry is back, and the wallet has checked the request again by itself.",
    },
  },
  ask: "Ask Bolat and Dana",
  nothingToPay: "There is nothing to pay yet: Aliya has to ask first.",
  askedWithoutName:
    "The request is out, but signed with an address and no name. The guest's wallet can prove the address and cannot say whose it is.",
  othersOwe: "Bolat and Dana owe nothing more at this table. The other guests have no wallet on this page.",
  payFor: { bolat: "Pay for Bolat", dana: "Pay for Dana" },
  arriving: "The payment is on its way. The next block will confirm it in a few seconds.",
  sendFake: "Send the fake request",
  sendLetter: "Send it from Aliya",
  turnOff: "Switch the registry off",
  turnOn: "Switch it back on",
  registryIsOff:
    "The name cannot be checked now, so the wallet does not call the request proven and does not offer to pay it. The request itself is not lost.",

  pay: "Pay",
  paid: "Paid",
  onItsWay: "On its way",
  unchecked: "Not checked yet",
  isAliya: "Proven: aliya.zcash",
  nameless: "Proven address, no name",
  notAliya: "Not proven to be aliya.zcash",
  collected: (received: string, asked: string) => `${received} of ${asked} TAZ`,
  emptyTable: "Nobody has been asked yet",

  wrote: ["Aliya wrote this one", "Bolat wrote this one himself"],
  proof: "The proof in the last line of the memo",
  forBolat: "Passes Bolat's check",
  forDana: "Passes if he shows it to Dana",
  yes: "yes",
  no: "no",
  readers: { world: "Anybody", bolat: "Bolat", dana: "Dana, if shown" },
  lensWorld: "Encrypted. Not even the sender or the amount can be seen. (Random bytes stand in for it here.)",
  lensBolat: "Proven: aliya.zcash. Only she or Bolat could have written it, and Bolat knows that he did not.",
  lensDana: "Proves nothing to Dana: Bolat holds a key that could have made the very same proof.",

  roles: { aliya: "asks for money", bolat: "has a Zcash Name", dana: "no Zcash Name" },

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

  foot: "New cryptography that nobody has audited yet: testnet only.",
  credits:
    "Built into a fork of Zingo PC by Zingo Labs (MIT). The beams, the running numbers and the decoding text are adapted from Magic UI (MIT).",
};

export type Words = typeof en;

const ru: Words = {
  title: "Разделите счёт. Докажите, что это вы.",
  lead: "Попросите друзей скинуться по имени Zcash. Они увидят, что просите именно вы, и сразу заплатят, а никто другой не узнает, что был ужин.",
  simulated:
    "Сеть и монеты на этой странице ненастоящие. Экраны, карточки и доказательства — тот же код, что в нашем форке Zingo PC.",
  navTestnet: "В testnet",

  whatItDoes: "Что умеет Dastarqan",
  done: "готово",
  next: "Дальше",
  startAgain: "Начать заново",
  failed: "Не получилось. Попробуйте ещё раз.",
  wallet: "Кошелёк",
  wallets: "Кошельки",
  walletsNote: "Рабочие экраны Zingo PC в цветах этой страницы.",
  people: { aliya: "Алия", bolat: "Болат", dana: "Дана", mallory: "Мэллори" },

  tasks: {
    split: {
      title: "Разделить счёт",
      note: "Приватная просьба каждому гостю",
      before:
        "Алия заплатила за ужин и хочет вернуть доли. Нажмите кнопку, чтобы попросить Болата и Дану, или сделайте это сами: «Разделить счёт» в её кошельке.",
      after: "Просьба ушла всем одной транзакцией. Кошелёк гостя уже проверил: просит действительно aliya.zcash.",
    },
    pay: {
      title: "Заплатить другу",
      note: "Прямо из просьбы",
      before: "Адрес и сумма уже есть в просьбе. Заплатите здесь, за столом или кнопкой «Заплатить» в кошельке гостя.",
      after: "Все заплатили. Кошелёк Алии сам собрал этот стол из сообщений внутри платежей.",
    },
    caller: {
      title: "Проверить, кто просит",
      note: "Мошенник под именем друга",
      before:
        "Мэллори напишет Болату от имени Алии: «Такси домой, срочно». Имя то же самое, но ключа Алии у Мэллори нет.",
      after: "Кошелёк Болата предупреждает, что имя не доказано. Сумма зачёркнута, кнопки «Заплатить» нет.",
    },
    message: {
      title: "Подписать сообщение",
      note: "Читатель знает, кто написал",
      before:
        "Алия пишет Болату и доказывает, что это она. Свой текст можно отправить из её кошелька кнопкой «Сообщение с подписью».",
      after: "Сообщение пришло в кошелёк Болата с отметкой: доказано, что его написала aliya.zcash.",
    },
    eyes: {
      title: "Узнать, кто что видит",
      note: "Блокчейн, Болат и Дана",
      before: "Просьба — обычное защищённое сообщение Zcash. Выберите читателя и посмотрите, что оно ему скажет.",
      after: "",
    },
    secret: {
      title: "Сохранить между двумя",
      note: "Доказательство для одного",
      before:
        "Одно из двух писем «от Алии» Болат написал сам. У него проверку проходят оба, а Дане не доказывает ничего ни одно. Поэтому Болат верит Алии, но не может использовать её письма против неё.",
      after: "",
    },
    outage: {
      title: "Пережить сбой",
      note: "Когда имена не проверить",
      before:
        "Имена проверяются по реестру Zcash Names. Выключите его и посмотрите, что кошелёк Болата сделает с просьбой.",
      after: "Реестр вернулся, и кошелёк сам проверил просьбу ещё раз.",
    },
  },
  ask: "Попросить Болата и Дану",
  nothingToPay: "Платить пока не за что: сначала Алия должна попросить.",
  askedWithoutName:
    "Просьба ушла, но с подписью адреса, без имени. Кошелёк гостя докажет адрес, а чей он, сказать не сможет.",
  othersOwe: "Болат и Дана за этот стол больше ничего не должны. У остальных гостей на этой странице нет кошелька.",
  payFor: { bolat: "Заплатить за Болата", dana: "Заплатить за Дану" },
  arriving: "Платёж в пути. Через несколько секунд его подтвердит следующий блок.",
  sendFake: "Отправить поддельную просьбу",
  sendLetter: "Отправить от Алии",
  turnOff: "Выключить реестр",
  turnOn: "Включить обратно",
  registryIsOff:
    "Сейчас имя не проверить, поэтому кошелёк не называет просьбу доказанной и не предлагает заплатить. Сама просьба не потерялась.",

  pay: "Заплатить",
  paid: "Заплачено",
  onItsWay: "В пути",
  unchecked: "Ещё не проверено",
  isAliya: "Доказано: aliya.zcash",
  nameless: "Адрес доказан, имени нет",
  notAliya: "Не доказано, что это aliya.zcash",
  collected: (received, asked) => `${received} из ${asked} TAZ`,
  emptyTable: "Пока никого не просили",

  wrote: ["Это написала Алия", "Это Болат написал сам"],
  proof: "Доказательство из последней строки сообщения",
  forBolat: "Проходит проверку у Болата",
  forDana: "Проходит, если показать Дане",
  yes: "да",
  no: "нет",
  readers: { world: "Посторонний", bolat: "Болат", dana: "Дана, если покажут" },
  lensWorld: "Зашифровано. Не видно даже отправителя и суммы. (Здесь вместо шифра случайные байты.)",
  lensBolat: "Доказано: aliya.zcash. Написать это могли только она или Болат, а Болат знает, что писал не он.",
  lensDana: "Дане это ничего не доказывает: у Болата есть ключ, которым можно сделать точно такое же доказательство.",

  roles: { aliya: "просит деньги", bolat: "есть имя Zcash", dana: "без имени" },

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

  foot: "Криптография новая, и аудита у неё пока не было: только для тестовой сети.",
  credits:
    "Встроено в форк Zingo PC от Zingo Labs (MIT). Лучи, бегущие числа и расшифровка текста переделаны из Magic UI (MIT).",
};

export const WORDS = { en, ru };
export type Language = keyof typeof WORDS;
