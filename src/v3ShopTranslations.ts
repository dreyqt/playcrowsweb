import type { LanguageCode } from './i18n'

type ShopCopy = {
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
