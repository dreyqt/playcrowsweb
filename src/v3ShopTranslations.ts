import type { LanguageCode } from './i18n'

type ShopCopy = {
  chooseShopServer: string
  v1Shop: string
  shopEvents: string
  v3WelcomeOffer: string
  v3WelcomeUntil: string
  v3WelcomeExpired: string
  shopServer: string
  v3Shop: string
  v3Starter: string
  v3DiamondSummon: string
  v3CraftingSupport: string
  v3SinglePurchase: string
  v3LimitReached: string
  v3AvailabilityFailed: string
}

export const v3ShopTranslations: Record<LanguageCode, ShopCopy> = {
  en: {
    chooseShopServer: "Choose your shop",
    v1Shop: "V1 Web Shop",
    shopEvents: "Events",
    v3WelcomeOffer: "V3 welcome gift: 10% off all packs with V3WELCOME10",
    v3WelcomeUntil: "Ends December 10, 2026 at 23:59 GMT+8.",
    v3WelcomeExpired: "The V3 welcome coupon has expired. If you already paid, contact support with your receipt before paying again.",
    shopServer: 'Shop server',
    v3Shop: 'V3 Web Shop',
    v3Starter: 'Starter & Progression',
    v3DiamondSummon: 'Diamond & Summon',
    v3CraftingSupport: 'Crafting Support',
    v3SinglePurchase: 'Each account can purchase this pack once.',
    v3LimitReached: 'This account already has a purchase or an order awaiting review for this pack.',
    v3AvailabilityFailed: 'Could not check this pack’s availability. Please try again.',
  },
  ko: {
    chooseShopServer: "상점을 선택하세요",
    v1Shop: "V1 웹 상점",
    shopEvents: "이벤트",
    v3WelcomeOffer: "V3 환영 혜택: V3WELCOME10 코드로 모든 패키지 10% 할인",
    v3WelcomeUntil: "2026년 12월 10일 23:59 (GMT+8) 종료.",
    v3WelcomeExpired: "V3 환영 쿠폰이 만료되었습니다. 이미 결제했다면 다시 결제하기 전에 영수증과 함께 지원팀에 문의하세요.",
    shopServer: '상점 서버',
    v3Shop: 'V3 웹 상점',
    v3Starter: '시작 및 성장',
    v3DiamondSummon: '다이아 및 소환',
    v3CraftingSupport: '제작 지원',
    v3SinglePurchase: '계정당 이 패키지는 한 번만 구매할 수 있습니다.',
    v3LimitReached: '이 계정에 이미 구매했거나 검토 중인 해당 패키지 주문이 있습니다.',
    v3AvailabilityFailed: '이 패키지의 구매 가능 여부를 확인할 수 없습니다. 다시 시도해 주세요.',
  },
  th: {
    chooseShopServer: "เลือกร้านค้าของคุณ",
    v1Shop: "ร้านค้า V1",
    shopEvents: "กิจกรรม",
    v3WelcomeOffer: "ของขวัญต้อนรับ V3: ลด 10% ทุกแพ็กด้วยโค้ด V3WELCOME10",
    v3WelcomeUntil: "สิ้นสุด 10 ธันวาคม 2026 เวลา 23:59 GMT+8",
    v3WelcomeExpired: "คูปองต้อนรับ V3 หมดอายุแล้ว หากชำระเงินแล้ว โปรดติดต่อฝ่ายสนับสนุนพร้อมใบเสร็จก่อนชำระอีกครั้ง",
    shopServer: 'เซิร์ฟเวอร์ร้านค้า',
    v3Shop: 'ร้านค้า V3',
    v3Starter: 'เริ่มต้นและพัฒนา',
    v3DiamondSummon: 'เพชรและการอัญเชิญ',
    v3CraftingSupport: 'สนับสนุนการคราฟต์',
    v3SinglePurchase: 'ซื้อแพ็กนี้ได้หนึ่งครั้งต่อบัญชี',
    v3LimitReached: 'บัญชีนี้เคยซื้อแพ็กนี้แล้วหรือมีคำสั่งซื้อที่รอตรวจสอบ',
    v3AvailabilityFailed: 'ไม่สามารถตรวจสอบสิทธิ์ซื้อแพ็กนี้ได้ โปรดลองอีกครั้ง',
  },
  pt: {
    chooseShopServer: "Escolha sua loja",
    v1Shop: "Loja V1",
    shopEvents: "Eventos",
    v3WelcomeOffer: "Boas-vindas ao V3: 10% de desconto em todos os pacotes com V3WELCOME10",
    v3WelcomeUntil: "Termina em 10 de dezembro de 2026 às 23:59 GMT+8.",
    v3WelcomeExpired: "O cupom de boas-vindas do V3 expirou. Se já pagou, envie o comprovante ao suporte antes de pagar novamente.",
    shopServer: 'Servidor da loja',
    v3Shop: 'Loja V3',
    v3Starter: 'Iniciante e Progressão',
    v3DiamondSummon: 'Diamantes e Invocação',
    v3CraftingSupport: 'Apoio à Criação',
    v3SinglePurchase: 'Cada conta pode comprar este pacote uma vez.',
    v3LimitReached: 'Esta conta já comprou o pacote ou tem um pedido aguardando análise.',
    v3AvailabilityFailed: 'Não foi possível verificar a disponibilidade deste pacote. Tente novamente.',
  },
  'zh-TW': {
    chooseShopServer: "選擇商城",
    v1Shop: "V1 網頁商城",
    shopEvents: "活動",
    v3WelcomeOffer: "V3 歡迎禮：使用 V3WELCOME10 購買所有禮包享九折",
    v3WelcomeUntil: "活動於 2026 年 12 月 10 日 23:59（GMT+8）結束。",
    v3WelcomeExpired: "V3 歡迎優惠券已到期。若已付款，請先附上收據聯絡客服再付款。",
    shopServer: '商城伺服器',
    v3Shop: 'V3 網頁商城',
    v3Starter: '新手與成長',
    v3DiamondSummon: '鑽石與召喚',
    v3CraftingSupport: '製作支援',
    v3SinglePurchase: '每個帳號限購此禮包一次。',
    v3LimitReached: '此帳號已購買此禮包，或有正在審核的訂單。',
    v3AvailabilityFailed: '無法確認此禮包的購買資格。請再試一次。',
  },
  ru: {
    chooseShopServer: "Выберите магазин",
    v1Shop: "Магазин V1",
    shopEvents: "События",
    v3WelcomeOffer: "Подарок V3: скидка 10% на все наборы по коду V3WELCOME10",
    v3WelcomeUntil: "До 10 декабря 2026 г., 23:59 GMT+8.",
    v3WelcomeExpired: "Срок действия приветственного купона V3 истёк. Если вы уже оплатили заказ, обратитесь в поддержку с квитанцией перед повторной оплатой.",
    shopServer: 'Сервер магазина',
    v3Shop: 'Магазин V3',
    v3Starter: 'Старт и развитие',
    v3DiamondSummon: 'Алмазы и призыв',
    v3CraftingSupport: 'Поддержка ремесла',
    v3SinglePurchase: 'Этот набор можно купить один раз на аккаунт.',
    v3LimitReached: 'На этом аккаунте набор уже куплен или заказ ожидает проверки.',
    v3AvailabilityFailed: 'Не удалось проверить доступность набора. Попробуйте ещё раз.',
  },
}
