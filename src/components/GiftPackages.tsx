import { useEffect, useMemo, useState } from 'react'
import { getBoostingCumulativeValue, getGiftPackages, type GiftPackageCategory } from '../giftPackageData'
import type { PlayCrowsServer } from '../server'
import { useI18n } from '../i18n'
import { HeroicBonusNotice } from './HeroicBonusNotice'
import { BoostingBonusNotice } from './BoostingBonusNotice'
import { DecemberBonusNotice } from './DecemberBonusNotice'
import { getEventCumulativeValue, useEarlyPromoActive } from '../promo'
import { V1EventNotice } from './V1EventNotice'
import { isLimitedV3Package } from '../lib/boostingPurchaseLimit'
import { useV3WelcomeDiscount, V3_WELCOME_END } from '../v3Welcome'

interface GiftPackagesProps {
  server: PlayCrowsServer
  selectedPackageId?: string | null
  onSelectPackage?: (packageId: string) => void
}

type ShopCategory = Exclude<GiftPackageCategory, 'september-supply' | 'october-supply' | 'november-supply'>

/*
 * Most item icons are resolved automatically from the reward name.
 * These aliases only cover filenames that intentionally use a shorter
 * or different name/capitalization inside public/images/.
 */
const REWARD_ICON_ALIASES: Record<string, string> = {
  "Gaspard's Savage Greatsword (Bound)": 'gaspars_savage_greatsword.png',
  "Zenesia's Ruling Segum (Attributed)": 'ruling_segum_of_zenesia.png',
  'Phoeneia of the Sun': 'Phoeneia_of_the_Sun.png',
  'Auroral Albanion': 'Auroral_Albanion.png',
  'Stymphalox of Steel': 'Stymphalox_of_Steel.png',
  'Mantikar of Nebula': 'Mantikar_of_Nebula.png',
  'Black Wing Special Supply': 'black_wings_special_supply.png',
  'Black Wings Special Supply (Attributed)': 'black_wings_special_supply.png',
  'Time Recharger Selection Chest (Bound)': 'time_recharger_selection_chest.png',
  'Time Recharger - Selection Chest (Bound)': 'time_recharger_selection_chest.png',
  'Sunset Splendid Weapon Style Summon x11 (Bound)': 'sunset_weapon_summon.png',
  "Sunset's Splendid Weapon Style Summon x11 (Bound)": 'sunset_weapon_summon.png',
  'Sunset Splendid Mount Summon x11 (Bound)': 'sunset_mount_summon.png',
  "Sunset's Splendid Mount Summon x11 (Bound)": 'sunset_mount_summon.png',
  'Time Recharger - Masarta Special Dungeon': 'time_recharger_masarta_special_dungeon.png',
  'Element Extraction of Harmony (Bound)': 'element_extraction_of_harmony.png',
  'Source of Wisdom (Bound)': 'source_wisdom.png',
  'Source of Growth (Bound)': 'source_growth.png',
  'Treasure Guild Coin Chest (Bound)': 'treasure_guild_coins.png',
  'High Seal of Advancement (Bound)': 'higher_seal_advancement.png',
  "Star's Memory (Bound)": 'star_memory.png',
  'Aura of Intense Expression (Attribution)': 'aura_intense_expression.png',
  'Cyclical Manifestation Energy (Attribution)': 'cyclical_manifestation_energy.png',
  'Diamonds': 'diamonds.png',
  'Mileage': 'mileage.png',
  'Crusade Loot Chest (Attributed)': 'crusader_spoils_chest.png',
  "Guardian's Scepter (Attribution)": 'guardian_scepter.png',
  'Shining Armor Enhancement Scroll Chest (Bound)': 'shining_armor_enhancement.png',
  'Shining Weapon Enhancement Scroll Chest (Bound)': 'shining_weapon_enhancement.png',
  'Shining Accessory Enhancement Scroll Chest (Bound)': 'shining_accessory_enhancement.png',
  'Wind Orb Chest (Attributed)': 'wind_orb_box.png',
  "Forgotten One's Remnant Selection Chest (Bound)": 'forgotten_ones_remnant_selection_chest.png',
  'Contibution Coin': 'contribution_coin.png',
  'NightCrows Stimulant of Growth (Bound)': 'nightcrows_stimulant_of_growth.png',
  'Night Crows Blessing Stimulant of Growth (Bound)': 'night_crows_blessings_stimulant_of_growth.png',
  'Elemental Extraction of Fusion 11 times (attribution)': 'elemental_extraction_of_fusion.png',
  'Elemental Extraction of   Fusion 11 times (attribution)': 'elemental_extraction_of_fusion.png',
  'Time Recharger - Land of Prosperty (Bound)': 'time_recharger_land_of_prosperity.png',
  '+10 Night Crows Beak Circlet (Bound)': 'night_crows_beak_circlet.png',
  '+10 Night Crows Feather Brooch (Bound)': 'night_crows_feather_brooch.png',
  '+10 Night Crows Claw Talisman (Bound)': 'night_crows_claw_talisman.png',
  '+10 nighthawk Mask (Attributed)': 'nighthawk_mask.png',
  '+10 nighthawk Taileather Whistle (attributed)': 'nighthawk_taileather_whistle.png',
  '[UC] Crafting Material Selection Chest (Bound)': 'uc_crafting_chest.png',
  'Brilliant Weapon Refinement Stone (Bound)': 'brilliant_weapon_refinement_stone.png',
  'Brilliant Armor Refinement Stone (Bound)': 'brilliant_armor_refinement_stone.png',
  'Brilliant Accessory Refinement Stone (Bound)': 'brilliant_accessory_refinement_stone.png',
  'Brilliant Weapon Refinement Stone Chest (Bound)': 'brilliant_refinement_stone_selection_chest.png',
  'Brilliant Armor Refinement Stone Chest (Bound)': 'brilliant_refinement_stone_selection_chest.png',
  'Brilliant Accessory Refinement Stone Chest (Bound)': 'brilliant_refinement_stone_selection_chest.png',
  'Night Crows Gear I x11 Selection Chest (Bound)': 'gear-chest.png',
  'Night Crows Gear II x11 Selection Chest (Bound)': 'gear-chest.png',
  'Night Crows Gear III x11 Selection Chest (Bound)': 'gear-chest.png',
  'Night Crows Gear I/II/III/IV x11 Selection Chest (Bound)': 'Night Crows Gear x11 Selection Chest (Bound).png',
  'Radiant Enhancement Scroll Selection Chest (Bound)': 'enhance_radiance_scroll_box.png',
  'Time Charging Device - Harpenon Sanctum (Attribution)': 'time_charging_harpenon.png',
  'Time Charging Device - Harpenon Sanctum (Bound)': 'time_charging_harpenon.png',
  '[L] Weapon Style Summon Challenge Ticket (Bound)': 'weapon_style_challenge_ticket.png',
  '[L] Mount Summon Challenge Ticket (Bound)': 'mount_challenge_ticket.png',
  'Elemental Extraction of Fusion 11 Times (Attribution)': 'elemental_extraction_of_fusion.png',
  'Element Extraction of Fusion x11 (Attribution)': 'elemental_extraction_of_fusion.png',
  "Eligio's Stimulant of EXP (Bound)": 'exp_bottle.png',
  "Night Crow's Stimulant of Growth (Bound)": 'nightcrows_stimulant_of_growth.png',
  'Shining Weapon Enhancement Scroll (Bound)': 'shining_weapon_enhancement.png',
  'Shining Armor Enhancement Scroll (Bound)': 'shining_armor_enhancement.png',
  'Shining Accessory Enhancement Scroll (Bound)': 'shining_accessory_enhancement.png',
  "Ancient Master's Alloy (Bound)": 'ancients_master_alloy.png',
  'Spell Rune Crystal I (Bound)': 'spell_rune_crystal_I.png',
  'Spell Starlight Crystal I (Bound)': 'spell_starlight_crystal_I.png',
  'Enchantment Frost Crystal I (Attributed)': 'enchantment_frost_crystal_I.png',
  '[C] Crafting Material x40 Selection Chest (Bound)': 'c_crafting_material_40_selection_chest.png',
}

function rewardNameToFilename(name: string) {
  const withoutQualifier = name
    .replace(/^\s*\+\d+\s+/i, '')
    .replace(/\s*\((?:bound|attributed|attribution)\)\s*/gi, ' ')
    .replace(/\bx11\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()

  return `${withoutQualifier
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')}.png`
}

function getRewardIconPath(name: string) {
  const filename = REWARD_ICON_ALIASES[name] ?? rewardNameToFilename(name)
  return `/images/${filename}`
}

function RewardIcon({ name, tMissing, unavailable }: { name: string; tMissing: string; unavailable: string }) {
  const [failed, setFailed] = useState(false)
  const iconPath = getRewardIconPath(name)

  useEffect(() => {
    setFailed(false)
  }, [iconPath])

  if (failed) {
    return (
      <div
        className="gift-reward-icon gift-reward-icon--fallback"
        title={`${tMissing}: ${iconPath}`}
        aria-label={`${name} ${unavailable}`}
      >
        {name.charAt(0).toUpperCase()}
      </div>
    )
  }

  return (
    <div className="gift-reward-icon">
      <img
        src={iconPath}
        alt=""
        className="gift-reward-icon__image"
        loading="lazy"
        onError={() => setFailed(true)}
      />
    </div>
  )
}

export function GiftPackages({ server, selectedPackageId, onSelectPackage }: GiftPackagesProps) {
  const { t } = useI18n()
  const promoActive = useEarlyPromoActive(server)
  const welcomeDiscount = useV3WelcomeDiscount(server)
  const giftPackages = useMemo(() => getGiftPackages(server), [server])
  const sections: Record<ShopCategory, { title: string; description: string }> = {
    'december-supply': { title: t('decemberPackages'), description: t('decemberPackagesDesc') },
    boosting: { title: t('boostingPacks'), description: t('boostingPacksDesc') },
    currency: { title: t('currency'), description: t('currencyDesc') },
    support: { title: t('supportPackages'), description: t('supportPackagesDesc') },
    'v3-starter': { title: t('v3Starter'), description: '' },
    'v3-diamond-summon': { title: t('v3DiamondSummon'), description: '' },
    'v3-crafting-support': { title: t('v3CraftingSupport'), description: '' },
  }
  const availableCategories = useMemo(
    () => (Object.keys(sections) as ShopCategory[]).filter(category =>
      giftPackages.some(item => item.category === category)
    ),
    [giftPackages]
  )
  const selectedCategory = useMemo<ShopCategory | null>(() => {
    if (!selectedPackageId) return null
    const category = giftPackages.find(item => item.id === selectedPackageId)?.category
    return category && category in sections ? category as ShopCategory : null
  }, [selectedPackageId, giftPackages])

  const [activeCategory, setActiveCategory] = useState<ShopCategory>(
    selectedCategory ?? availableCategories[0] ?? 'currency'
  )
  const [rewardModalPackageId, setRewardModalPackageId] = useState<string | null>(null)

  useEffect(() => {
    if (selectedCategory) {
      setActiveCategory(selectedCategory)
      return
    }
    if (!availableCategories.includes(activeCategory)) {
      setActiveCategory(availableCategories[0] ?? 'currency')
    }
  }, [selectedCategory, availableCategories, activeCategory])

  const rewardModalPackage = useMemo(
    () => giftPackages.find(item => item.id === rewardModalPackageId) ?? null,
    [rewardModalPackageId, giftPackages]
  )

  useEffect(() => {
    if (!rewardModalPackageId) return

    const previousOverflow = document.body.style.overflow
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setRewardModalPackageId(null)
    }

    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [rewardModalPackageId])

  const section = sections[activeCategory]
  const visiblePackages = giftPackages
    .filter(item => item.category === activeCategory)
    .sort((a, b) => {
      if (activeCategory !== 'support') return 0
      return Number(Boolean(b.isNew)) - Number(Boolean(a.isNew))
    })

  return (
    <section className="gift-packages">
      <div className="gift-packages__header">
        <h2>{t('webShop')}</h2>
        <p>{t('webShopIntro')}</p>
      </div>

      {welcomeDiscount > 0 && (
        <aside className="mb-6 rounded-xl border border-[#a78bfa]/45 bg-[#8b5cf6]/10 p-4 sm:p-5">
          <p className="text-base font-bold text-[#e9ddff]">{t('v3WelcomeOffer')}</p>
          <time dateTime={V3_WELCOME_END} className="mt-2 block text-sm text-[#c4b5fd]">{t('v3WelcomeUntil')}</time>
        </aside>
      )}
      {server === 'v1' && <div className="mb-6"><V1EventNotice server={server} /></div>}

      {server === 'v1' && activeCategory !== 'december-supply' && (
        <div className="mb-6">
          <HeroicBonusNotice />
        </div>
      )}

      {availableCategories.length > 1 && (
        <nav className="gift-package-tabs" aria-label={t('webShop')}>
          {availableCategories.map(category => (
            <button
              key={category}
              type="button"
              className={`gift-package-tabs__button ${
                activeCategory === category ? 'gift-package-tabs__button--active' : ''
              }`}
              onClick={() => setActiveCategory(category)}
              aria-pressed={activeCategory === category}
            >
              {sections[category].title}
            </button>
          ))}
        </nav>
      )}

      <div className="gift-package-category">
        <div className="mb-4">
          <h3 className="text-xl font-bold text-[#eee9df]">{section.title}</h3>
          {section.description && <p className="mt-1 text-sm text-[#8f8b84]">{section.description}</p>}
        </div>

        {activeCategory === 'december-supply' && (
          <div className="mb-6">
            <DecemberBonusNotice />
          </div>
        )}

        {activeCategory === 'boosting' && (
          <div className="mb-5">
            <BoostingBonusNotice server={server} compact />
          </div>
        )}

        <div className="gift-packages__grid">
          {visiblePackages.map(giftPackage => {
            const isSelected = selectedPackageId === giftPackage.id

            return (
              <article
                className={`gift-package-card ${isSelected ? 'gift-package-card--selected' : ''}`}
                key={giftPackage.id}
              >
                <header className="gift-package-card__header">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="gift-package-card__label">
                        {server === 'v3' ? 'V3' : giftPackage.category === 'boosting'
                          ? t('boostingPackage')
                          : giftPackage.category === 'december-supply'
                          ? t('decemberPackage')
                          : giftPackage.category === 'currency'
                          ? t('currency')
                          : t('supportPackage')}
                      </span>
                      {giftPackage.isNew && (
                        <span className="inline-flex items-center rounded-full border border-[#e7c36a]/60 bg-[#e7c36a]/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.14em] text-[#f1d487] shadow-[0_0_16px_rgba(231,195,106,0.14)]">
                          {t('newBadge')}
                        </span>
                      )}
                      {giftPackage.oneTimeEventBonus && (
                        <span className="inline-flex items-center rounded-full border border-[#d66cff]/60 bg-[#d66cff]/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.14em] text-[#e4a7ff] shadow-[0_0_16px_rgba(214,108,255,0.14)]">
                          {t('eventBonus')}
                        </span>
                      )}
                    </div>
                    <h3>{giftPackage.title}</h3>
                    <div className="mt-1 text-xl font-bold text-[#c9aa68]">
                      ${giftPackage.amount.toLocaleString()}
                    </div>
                  </div>

                  {isSelected && (
                    <span className="gift-package-card__selected">{t('selected')}</span>
                  )}
                </header>

                {promoActive && <p className="px-[18px] pb-4 text-sm font-semibold text-[#f1d487]">4× {t('cumulativeValue')}: ${getEventCumulativeValue(server, giftPackage.amount).toLocaleString('en-US')} USD</p>}

                {isLimitedV3Package(server, giftPackage.id) && (
                  <p className="px-[18px] pb-4 text-xs font-semibold text-[#f1d487]">{t('v3SinglePurchase')}</p>
                )}

                {giftPackage.category === 'boosting' && (
                  <div className="space-y-2 px-[18px] pb-4 text-xs">
                    <p className="text-[#a9a39a]">{t('boostingIncludedRewards')}: {giftPackage.rewards.length}</p>
                    {server === 'v1' && <p className="font-semibold text-[#f1d487]">{t('boostingSinglePurchaseBadge')}</p>}
                    {server === 'v2' && (
                      <p className="font-semibold text-[#c4b5fd]">2× {t('cumulativeValue')}: ${getBoostingCumulativeValue(server, giftPackage.amount).toLocaleString('en-US')}</p>
                    )}
                    {giftPackage.amount === 500 && <p className="font-semibold text-[#f1d487]">+ {t('boostingAccessoryBonus')}</p>}
                    {giftPackage.amount === 1000 && <p className="font-semibold text-[#f1d487]">+ {t('boostingWeaponBonus')}</p>}
                  </div>
                )}

                <div className="gift-package-card__actions">
                  <button
                    type="button"
                    className="gift-package-card__rewards-button"
                    onClick={() => setRewardModalPackageId(giftPackage.id)}
                  >
                    {t('viewRewards')}
                  </button>

                  {onSelectPackage && (
                    <button
                      type="button"
                      className="gift-package-card__button"
                      onClick={() => onSelectPackage(giftPackage.id)}
                      aria-label={server === 'v3' ? `${t('select')} ${giftPackage.title} · $${giftPackage.amount.toLocaleString()}` : undefined}
                    >
                      {t('select')} {giftPackage.title}
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      </div>

      <div className="gift-packages__notice">{t('packageContinueNotice')}</div>

      {rewardModalPackage && (
        <div
          className="gift-rewards-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gift-rewards-modal-title"
          onMouseDown={event => {
            if (event.currentTarget === event.target) setRewardModalPackageId(null)
          }}
        >
          <div className="gift-rewards-modal__panel">
            <div className="gift-rewards-modal__header shrink-0">
              <div>
                <span className="gift-package-card__label">{t('rewards')}</span>
                <h3 id="gift-rewards-modal-title">{rewardModalPackage.title}</h3>
                <div className="gift-rewards-modal__price">
                  ${rewardModalPackage.amount.toLocaleString()}
                </div>
              </div>
              <button
                type="button"
                className="gift-rewards-modal__close"
                onClick={() => setRewardModalPackageId(null)}
                aria-label={t('close')}
                title={t('close')}
              >
                ×
              </button>
            </div>

            <div className="min-h-0 overflow-y-auto">
            {rewardModalPackage.oneTimeEventBonus && (
              <div className="mx-4 mt-4 rounded-lg border border-[#d9b85f]/50 bg-[#d9b85f]/10 p-4">
                <div className="text-[11px] font-black uppercase tracking-[0.16em] text-[#e7c36a]">{t('oneTimeEventBonusTitle')}</div>
                <div className="mt-1 text-base font-bold text-[#f5efe2]">
                  {rewardModalPackage.oneTimeEventBonus}
                </div>
                <div className="mt-1 text-xs text-[#a9a39a]">{t('oneTimeEventBonusRule')}</div>
              </div>
            )}

            {rewardModalPackage.category === 'boosting' && (
              <div className="mx-4 mt-4">
                <BoostingBonusNotice server={server} packageAmount={rewardModalPackage.amount} />
                <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-[#a9a39a]">{t('boostingIncludedRewards')} · {rewardModalPackage.rewards.length}</p>
              </div>
            )}

            <ul className="gift-rewards-modal__list" style={{ overflowY: 'visible' }}>
              {rewardModalPackage.rewards.map(reward => (
                <li key={reward.name} className="gift-package-card__reward-row">
                  <RewardIcon
                    name={reward.name}
                    tMissing={t('missingIcon')}
                    unavailable={t('iconUnavailable')}
                  />
                  <div className="gift-package-card__reward-copy">
                    <div className="gift-package-card__reward-name">{reward.name}</div>
                  </div>
                  {reward.quantity !== undefined && (
                    <strong className="gift-package-card__reward-quantity">
                      ×{reward.quantity.toLocaleString()}
                    </strong>
                  )}
                </li>
              ))}
            </ul>
            </div>

            {onSelectPackage && (
              <button
                type="button"
                className="gift-package-card__button gift-rewards-modal__select"
                onClick={() => {
                  onSelectPackage(rewardModalPackage.id)
                  setRewardModalPackageId(null)
                }}
              >
                {t('select')} {rewardModalPackage.title}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
