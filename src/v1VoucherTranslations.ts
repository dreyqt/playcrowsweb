import type { LanguageCode } from './i18n'

type VoucherCopy = {
  promoEnded: string
  promoNotEligible: string
  promoApplied: string
  promoExpiredReview: string
  earlyPromotionEnded: string
  redeemDesc: string
  promoPayPalExcluded: string
  promoPaymentMethods: string
  promoBannerTitle: string
  promoBannerHeading: string
  promoUpcoming: string
  promoLive: string
  promoStartsAt: string
  promoNoon: string
  promoCumulativeRule: string
  promoCumulativeBasis: string
  promoSeparateRewards: string
  promoCumulativeEstimate: string
  promoCumulativeTiming: string
  promoEndsAt: string
}

export const v1VoucherTranslations: Record<LanguageCode, VoucherCopy> = {
  en: {
    promoEnded: "V1DEC50 is available from December 6, 2026 at 12:00 noon to December 7, 2026 at 12:00 noon (GMT+8).",
    promoNotEligible: 'V1DEC50 applies to eligible V1 Web Shop packages during the offer. PayPal is excluded.',
    promoApplied: 'V1DEC50 applied. Pay 50% less and receive the full selected package rewards.',
    promoExpiredReview: 'V1DEC50 has expired. Return to Payment, remove the code, and review the regular payment amount before submitting.',
    earlyPromotionEnded: 'The V1DEC50 offer is not currently available.',
    redeemDesc: 'Enter V1DEC50 for 50% off before completing an eligible payment.',
    promoPayPalExcluded: 'V1DEC50 cannot be used with PayPal. PayPal checkout uses the regular price.',
    promoPaymentMethods: "50% voucher: GCash, Wise and ByBit only. PayPal pays the regular price and still earns 4× cumulative credit during the event.",
    promoBannerTitle: '24-hour V1 offer',
    promoBannerHeading: "50% OFF + 4× cumulative credit",
    promoEndsAt: 'Ends at',
    promoUpcoming: "Upcoming · 24-hour V1 event",
    promoLive: "Live now · 24-hour V1 event",
    promoStartsAt: "Starts at",
    promoNoon: "12:00 noon GMT+8",
    promoCumulativeRule: "All V1 payment methods earn 4× cumulative credit automatically, including PayPal. No code is needed for 4× credit.",
    promoCumulativeBasis: "Cumulative credit uses the full listed package value × quantity × 4. A $100 package earns $400 cumulative credit.",
    promoSeparateRewards: "Package items, bonus bundles and December Garuda progress keep their usual listed values; the 4× multiplier applies only to cumulative credit.",
    promoCumulativeEstimate: "Estimated cumulative credit",
    promoCumulativeTiming: "Eligibility is confirmed after payment verification. Manual payments use submission time; PayPal uses its payment capture time. The qualifying time must fall within the event.",
  },
  ko: {
    promoEnded: "V1DEC50은 2026년 12월 6일 정오 12:00부터 12월 7일 정오 12:00까지(GMT+8) 사용할 수 있습니다.",
    promoNotEligible: 'V1DEC50은 행사 기간 중 V1 WEB 상점의 대상 패키지에 적용됩니다. PayPal은 제외됩니다.',
    promoApplied: 'V1DEC50이 적용되었습니다. 50% 할인된 금액으로 선택한 패키지의 전체 보상을 받습니다.',
    promoExpiredReview: 'V1DEC50이 종료되었습니다. 결제 단계로 돌아가 코드를 제거하고 일반 결제 금액을 확인한 후 제출해 주세요.',
    earlyPromotionEnded: '현재 V1DEC50 행사를 이용할 수 없습니다.',
    redeemDesc: '대상 결제를 완료하기 전에 V1DEC50을 입력하여 50% 할인을 받으세요.',
    promoPayPalExcluded: 'V1DEC50은 PayPal에 사용할 수 없습니다. PayPal 결제에는 일반 가격이 적용됩니다.',
    promoPaymentMethods: "50% 할인 코드: GCash, Wise, ByBit 전용. PayPal은 정상 가격으로 결제하며 이벤트 기간 동안 누적 크레딧 4배를 받습니다.",
    promoBannerTitle: 'V1 24시간 할인 행사',
    promoBannerHeading: "50% 할인 + 누적 크레딧 4배",
    promoEndsAt: '종료 시각:',
    promoUpcoming: "예정 · V1 24시간 이벤트",
    promoLive: "진행 중 · V1 24시간 이벤트",
    promoStartsAt: "시작 시각:",
    promoNoon: "정오 12:00 GMT+8",
    promoCumulativeRule: "PayPal을 포함한 모든 V1 결제 수단에 누적 크레딧 4배가 자동 적용됩니다. 4배 크레딧에는 코드가 필요하지 않습니다.",
    promoCumulativeBasis: "누적 크레딧은 패키지 정상 표시 가격 × 수량 × 4입니다. $100 패키지는 $400 누적 크레딧을 제공합니다.",
    promoSeparateRewards: "패키지 아이템, 보너스 묶음 및 12월 가루다 진행도는 기존 표시 기준을 유지합니다. 4배 배율은 누적 크레딧에만 적용됩니다.",
    promoCumulativeEstimate: "예상 누적 크레딧",
    promoCumulativeTiming: "결제 확인 후 적용 여부가 확정됩니다. 수동 결제는 신청 제출 시각, PayPal은 결제 승인 완료 시각을 기준으로 하며 해당 시각이 이벤트 기간 내여야 합니다.",
  },
  th: {
    promoEnded: "ใช้ V1DEC50 ได้ตั้งแต่วันที่ 6 ธันวาคม 2026 เวลา 12:00 น. (เที่ยง) ถึงวันที่ 7 ธันวาคม 2026 เวลา 12:00 น. (เที่ยง) GMT+8",
    promoNotEligible: 'V1DEC50 ใช้กับแพ็กเกจ V1 Web Shop ที่ร่วมรายการในช่วงโปรโมชั่น ไม่รวม PayPal',
    promoApplied: 'ใช้ V1DEC50 แล้ว ชำระน้อยลง 50% และรับรางวัลทั้งหมดของแพ็กเกจที่เลือก',
    promoExpiredReview: 'V1DEC50 หมดอายุแล้ว โปรดกลับไปขั้นตอนชำระเงิน นำโค้ดออก และตรวจสอบยอดราคาปกติก่อนส่ง',
    earlyPromotionEnded: 'ขณะนี้ยังไม่สามารถใช้โปรโมชั่น V1DEC50 ได้',
    redeemDesc: 'กรอก V1DEC50 เพื่อรับส่วนลด 50% ก่อนชำระเงินด้วยวิธีที่ร่วมรายการ',
    promoPayPalExcluded: 'V1DEC50 ไม่สามารถใช้กับ PayPal ได้ การชำระผ่าน PayPal จะใช้ราคาปกติ',
    promoPaymentMethods: "โค้ดลด 50%: เฉพาะ GCash, Wise และ ByBit ส่วน PayPal ชำระราคาปกติและยังได้เครดิตสะสม 4 เท่าในช่วงกิจกรรม",
    promoBannerTitle: 'โปรโมชั่น V1 24 ชั่วโมง',
    promoBannerHeading: "ลด 50% + เครดิตสะสม 4 เท่า",
    promoEndsAt: 'สิ้นสุดเวลา',
    promoUpcoming: "เร็ว ๆ นี้ · กิจกรรม V1 24 ชั่วโมง",
    promoLive: "เริ่มแล้ว · กิจกรรม V1 24 ชั่วโมง",
    promoStartsAt: "เริ่มเวลา",
    promoNoon: "12:00 น. (เที่ยง) GMT+8",
    promoCumulativeRule: "ทุกวิธีชำระเงินของ V1 รวมถึง PayPal รับเครดิตสะสม 4 เท่าโดยอัตโนมัติ ไม่ต้องใช้โค้ดสำหรับเครดิต 4 เท่า",
    promoCumulativeBasis: "เครดิตสะสมคิดจากราคาเต็มของแพ็กเกจ × จำนวน × 4 แพ็กเกจ $100 ได้เครดิตสะสม $400",
    promoSeparateRewards: "ไอเทมแพ็กเกจ ชุดโบนัส และความคืบหน้า Garuda เดือนธันวาคมยังคงคิดตามมูลค่าปกติ ตัวคูณ 4 เท่าใช้เฉพาะเครดิตสะสม",
    promoCumulativeEstimate: "เครดิตสะสมโดยประมาณ",
    promoCumulativeTiming: "ยืนยันสิทธิ์หลังตรวจสอบการชำระเงิน การชำระแบบแนบหลักฐานใช้เวลาส่งคำขอ ส่วน PayPal ใช้เวลาตัดชำระสำเร็จ โดยเวลานั้นต้องอยู่ในช่วงกิจกรรม",
  },
  pt: {
    promoEnded: "V1DEC50 está disponível de 6 de dezembro de 2026 às 12:00 (meio-dia) até 7 de dezembro de 2026 às 12:00 (meio-dia), GMT+8.",
    promoNotEligible: 'V1DEC50 vale para pacotes elegíveis da Web Shop V1 durante a oferta. PayPal não está incluído.',
    promoApplied: 'V1DEC50 aplicado. Pague 50% menos e receba todas as recompensas do pacote selecionado.',
    promoExpiredReview: 'V1DEC50 expirou. Volte à etapa Pagamento, remova o código e confira o valor normal antes de enviar.',
    earlyPromotionEnded: 'A oferta V1DEC50 não está disponível no momento.',
    redeemDesc: 'Digite V1DEC50 para obter 50% de desconto antes de concluir um pagamento elegível.',
    promoPayPalExcluded: 'V1DEC50 não pode ser usado com PayPal. O pagamento pelo PayPal usa o preço normal.',
    promoPaymentMethods: "Cupom de 50%: somente GCash, Wise e ByBit. PayPal cobra o preço normal e também concede crédito cumulativo 4× durante o evento.",
    promoBannerTitle: 'Oferta V1 de 24 horas',
    promoBannerHeading: "50% de desconto + crédito cumulativo 4×",
    promoEndsAt: 'Termina em',
    promoUpcoming: "Em breve · Evento V1 de 24 horas",
    promoLive: "Disponível agora · Evento V1 de 24 horas",
    promoStartsAt: "Começa em",
    promoNoon: "12:00 (meio-dia) GMT+8",
    promoCumulativeRule: "Todos os métodos de pagamento V1 recebem crédito cumulativo 4× automaticamente, incluindo PayPal. Não é preciso código para o crédito 4×.",
    promoCumulativeBasis: "O crédito cumulativo usa o preço integral do pacote × quantidade × 4. Um pacote de $100 gera $400 de crédito cumulativo.",
    promoSeparateRewards: "Itens, conjuntos de bônus e progresso de Garuda de dezembro mantêm seus valores normais. O multiplicador 4× vale somente para o crédito cumulativo.",
    promoCumulativeEstimate: "Crédito cumulativo estimado",
    promoCumulativeTiming: "A elegibilidade é confirmada após a verificação do pagamento. Pagamentos manuais usam a hora do envio; PayPal usa a hora da captura do pagamento. Esse horário deve estar dentro do evento.",
  },
  'zh-TW': {
    promoEnded: "V1DEC50 適用時間為 2026 年 12 月 6 日中午 12:00 至 12 月 7 日中午 12:00（GMT+8）。",
    promoNotEligible: 'V1DEC50 適用於活動期間符合資格的 V1 WEB 商店方案。PayPal 不適用。',
    promoApplied: '已套用 V1DEC50。付款享五折，並獲得所選方案的完整獎勵。',
    promoExpiredReview: 'V1DEC50 已到期。請返回付款步驟、移除代碼並確認原價付款金額後再提交。',
    earlyPromotionEnded: '目前無法使用 V1DEC50 優惠。',
    redeemDesc: '使用適用的付款方式完成交易前，輸入 V1DEC50 即可享五折優惠。',
    promoPayPalExcluded: 'V1DEC50 無法用於 PayPal。PayPal 結帳將使用原價。',
    promoPaymentMethods: "五折代碼：僅限 GCash、Wise 和 ByBit。PayPal 按原價付款，活動期間仍可獲得 4 倍累積額度。",
    promoBannerTitle: 'V1 24 小時優惠',
    promoBannerHeading: "五折優惠（50% OFF）+ 4 倍累積額度",
    promoEndsAt: '結束時間：',
    promoUpcoming: "即將開始 · V1 24 小時活動",
    promoLive: "現正進行 · V1 24 小時活動",
    promoStartsAt: "開始時間：",
    promoNoon: "中午 12:00 GMT+8",
    promoCumulativeRule: "所有 V1 付款方式（包括 PayPal）自動獲得 4 倍累積額度，無需輸入代碼。",
    promoCumulativeBasis: "累積額度以方案完整標價 × 數量 × 4 計算。$100 方案可獲得 $400 累積額度。",
    promoSeparateRewards: "方案道具、額外獎勵組合及 12 月 Garuda 進度維持原有標價計算，4 倍加成僅適用於累積額度。",
    promoCumulativeEstimate: "預估累積額度",
    promoCumulativeTiming: "資格將於付款驗證後確認。人工付款以申請提交時間為準；PayPal 以扣款完成時間為準，該時間必須在活動期間內。",
  },
  ru: {
    promoEnded: "V1DEC50 действует с 6 декабря 2026 года, 12:00 (полдень), до 7 декабря 2026 года, 12:00 (полдень), GMT+8.",
    promoNotEligible: 'V1DEC50 действует на подходящие пакеты WEB Shop V1 во время акции. PayPal исключён.',
    promoApplied: 'V1DEC50 применён. Заплатите на 50% меньше и получите все награды выбранного пакета.',
    promoExpiredReview: 'Срок действия V1DEC50 истёк. Вернитесь к оплате, удалите код и проверьте обычную сумму перед отправкой.',
    earlyPromotionEnded: 'Акция V1DEC50 сейчас недоступна.',
    redeemDesc: 'Введите V1DEC50, чтобы получить скидку 50% до завершения оплаты подходящим способом.',
    promoPayPalExcluded: 'V1DEC50 нельзя использовать с PayPal. При оплате через PayPal действует обычная цена.',
    promoPaymentMethods: "Код на скидку 50%: только GCash, Wise и ByBit. PayPal оплачивается по обычной цене и также даёт накопительный зачёт 4× во время события.",
    promoBannerTitle: 'Акция V1 на 24 часа',
    promoBannerHeading: "Скидка 50% + накопительный зачёт 4×",
    promoEndsAt: 'Окончание:',
    promoUpcoming: "Скоро · Событие V1 на 24 часа",
    promoLive: "Уже идёт · Событие V1 на 24 часа",
    promoStartsAt: "Начало:",
    promoNoon: "12:00 (полдень) GMT+8",
    promoCumulativeRule: "Все способы оплаты V1, включая PayPal, автоматически дают накопительный зачёт 4×. Код для зачёта 4× не нужен.",
    promoCumulativeBasis: "Накопительный зачёт: полная цена пакета × количество × 4. Пакет за $100 даёт $400 накопительного зачёта.",
    promoSeparateRewards: "Предметы пакета, бонусные наборы и прогресс Garuda за декабрь сохраняют обычные значения. Множитель 4× применяется только к накопительному зачёту.",
    promoCumulativeEstimate: "Ожидаемый накопительный зачёт",
    promoCumulativeTiming: "Право на бонус подтверждается после проверки оплаты. Для ручной оплаты учитывается время подачи заявки, для PayPal — время списания платежа. Оно должно попадать в период события.",
  },
}
