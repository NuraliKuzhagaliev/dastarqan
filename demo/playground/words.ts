/** The playground's own text. The wallets speak the language of Zingo PC's translations. */
const en = {
  lead: "Split a bill by Zcash Name. Your friends see that it is really you who asks.",
  simulated: "Simulated network and coins. Screens, cards and proofs are the code that runs in Zingo PC.",
  dinner: "Aliya splits a dinner",
  dinnerHint: "Bolat and Dana each get a private request. Pay it in their wallets and watch Aliya's table fill.",
  scam: "Mallory pretends to be Aliya",
  scamHint: "The same request, the same name. Without Aliya's key it is marked as not proven, with no way to pay.",
  offline: "Switch the name registry off",
  online: "Switch the name registry on",
  offlineHint: "Nobody is called proven while names cannot be checked. Nothing is lost.",
  forge: "Bolat forges a message",
  forgeHint: "Bolat can make a proof as good as Aliya's. So he can trust it, and can never use it against her.",
  forgeTitle: "Two messages “from Aliya to Bolat”. One of them Bolat wrote himself.",
  forBolat: "Passes Bolat's check",
  forDana: "Passes if Bolat shows it to Dana",
  yes: "yes",
  no: "no",
  forgeEnd:
    "Both pass, and only Bolat knows which one he made. To Dana neither proves anything: the conversation stays private, even from its own reader.",
  organiser: "asks for money",
  guest: "has a Zcash Name",
  contact: "no name, known as a contact",
  wallets: "Wallets",
};

const ru: typeof en = {
  lead: "Разделите счёт по именам Zcash. Друзья увидят, что просите именно вы.",
  simulated:
    "Сеть и монеты здесь ненастоящие. Экраны, карточки и доказательства — тот же код, что работает в Zingo PC.",
  dinner: "Алия делит счёт за ужин",
  dinnerHint: "Болат и Дана получат приватные просьбы. Заплатите в их кошельках и смотрите, как заполняется стол Алии.",
  scam: "Мэллори притворяется Алиёй",
  scamHint: "Та же просьба, то же имя. Но без ключа Алии она помечена как недоказанная, и заплатить по ней нельзя.",
  offline: "Выключить реестр имён",
  online: "Включить реестр имён",
  offlineHint: "Пока имена не проверить, никто не считается доказанным. Ничего не теряется.",
  forge: "Болат подделывает сообщение",
  forgeHint: "Болат может сделать такое же доказательство. Поэтому он ему верит, но не может использовать против Алии.",
  forgeTitle: "Два сообщения «от Алии Болату». Одно из них Болат написал сам.",
  forBolat: "Проходит проверку у Болата",
  forDana: "Проходит, если Болат покажет Дане",
  yes: "да",
  no: "нет",
  forgeEnd:
    "Проходят оба, и только Болат знает, какое сделал он. Дане не доказывает ничего ни одно: разговор остаётся приватным даже от своего читателя.",
  organiser: "просит деньги",
  guest: "есть имя Zcash",
  contact: "без имени, в контактах",
  wallets: "Кошельки",
};

export const WORDS = { en, ru };
