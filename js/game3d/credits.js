// BLUFF CLUB v2.0 — CC BY 4.0 model credits (authors embedded in each Sketchfab GLB)
import { openModal } from '../core/ui.js?v=3.5.4';
import { esc } from '../core/util.js?v=3.5.4';

export const CREDITS = [
  // v3.5.4 additions — DEBT PIT 독립 서브 게임 신규 3D 에셋 (CC BY 4.0 · Sketchfab · WebP 경량화)
  { file: 'debt-pit/assets/3d/vintage_telephone.glb', title: 'Vintage Telephone', author: 'mvrc.art (Maxim Mavrichev)', handle: 'mvrc.art', url: 'https://sketchfab.com/3d-models/vintage-telephone-5b5d2f1ece3745279f2129fff13933d5', license: 'CC BY 4.0' },
  { file: 'debt-pit/assets/3d/dystopian_atm.glb', title: 'game ready dystopian gritty cash machine', author: 'BatOnDrugs', handle: 'batondrugs', url: 'https://sketchfab.com/3d-models/game-ready-dystopian-gritty-cash-machine-5c16f0a06c0b43e09435186c65dc227f', license: 'CC BY 4.0' },
  { file: 'debt-pit/assets/3d/gold_coin.glb', title: 'CC0 - Gold Coin Blank', author: 'plaggy', handle: 'plaggy', url: 'https://sketchfab.com/3d-models/cc0-gold-coin-blank-79453f714c0e46ce98fdb4f145e06462', license: 'CC BY 4.0' },
  { file: 'room.glb', title: 'Interogation Room', author: 'denis_cliofas', handle: 'denis_cliofas', url: 'https://sketchfab.com/3d-models/interogation-room-6e9151ec29494469a74081ddc054d569' },
  { file: 'shotgun.glb', title: 'Remington 870 (PBR|GR)', author: 'tris.blend', handle: 'tris09', url: 'https://sketchfab.com/3d-models/remington-870-pbrgr-26e37df4c38c4e8a9da8adeb4b66bff6' },
  { file: 'shell.glb', title: 'Shotgun shell - game-ready', author: 'kamsz', handle: 'kamsz', url: 'https://sketchfab.com/3d-models/shotgun-shell-game-ready-e213dfda76834d1a85dfe9410167cc2c' },
  { file: 'magnifier.glb', title: 'Magnifier', author: 'Samuel Francis Johnson (Oneironauticus)', handle: 'oneironauticus', url: 'https://sketchfab.com/3d-models/magnifier-422247e5c79c4a62958bb2bad786072f' },
  { file: 'handsaw.glb', title: 'Scie égoine (Handsaw)', author: 'payetw974', handle: 'payetw974', url: 'https://sketchfab.com/3d-models/scie-egoine-handsaw-0c2cd4f9aca341699807a3a893ae4065' },
  { file: 'handcuffs.glb', title: 'Low Poly Handcuffs', author: 'hempter', handle: 'evilonamission', url: 'https://sketchfab.com/3d-models/low-poly-handcuffs-da1c82132ae64c13914904329799f56e' },
  { file: 'soda_can.glb', title: 'Soda can', author: 'Fridge (Youssef Darwish)', handle: 'youssefdarwish01', url: 'https://sketchfab.com/3d-models/soda-can-56d1158e9e0b4775af1fd69c7ab535f2' },
  { file: 'medkit.glb', title: 'First aid box', author: 'TahirNilin', handle: 'TahirNilin', url: 'https://sketchfab.com/3d-models/first-aid-box-b09587662ab3469bb24f23be6a6fd033' },
  { file: 'phone.glb', title: "90's Retro Phone", author: 'Nouman Sultan', handle: 'noumansultan', url: 'https://sketchfab.com/3d-models/90s-retro-phone-cc8faf64f9a3412fb2e8e96248060fdc' },
  { file: 'dealer_mask.glb', title: 'Plague Doctor Mask', author: 'sui (jjosh.wwashington)', handle: 'jjosh.wwashington', url: 'https://sketchfab.com/3d-models/plague-doctor-mask-d5a913dd1c7d4685b160c74584e2e2ab' },
  // v3.2.2 additions — REAL Soviet weapons ammo crate replaces the old supply box (lil_bentley, CC BY 4.0 · WebP 0.96 MB)
  { file: 'assets/models/soviet_ammo_crate.glb', title: 'Soviet Weapons Ammo Crate Box Animated (Low Poly)', author: 'lil_bentley', handle: 'lil_bentley', url: 'https://sketchfab.com/3d-models/soviet-weapons-ammo-crate-box-animated-low-poly-e8566467ba3f4dffb686a669add07b3f', license: 'CC BY 4.0', anim: 'lid · locks · body (carbines hidden)' },
  { file: 'dealer_hands.glb', title: 'Tactical Combat Gloves - Game Ready', author: 'Exactly (txyrm70)', handle: 'txyrm70', url: 'https://sketchfab.com/3d-models/tactical-combat-gloves-game-ready-5e8f53fcba864163a199fa22baa653cb' },
  { file: 'inverter.glb', title: 'Vintage Industrial Light Switches Type A', author: 'Mad_Lobster_Workshop', handle: 'Mad_Lobster_Workshop', url: 'https://sketchfab.com/3d-models/vintage-industrial-light-switches-type-a-731c91e0943546ecab6454aadd381f98' },
  { file: 'steal_chip.glb', title: 'Chip Style 1', author: 'Jack Jaeger (jh.4amm)', handle: 'jh.4amm', url: 'https://sketchfab.com/3d-models/chip-style-1-c16763e8e8a34389b6cc40d85537f04d' },
  { file: 'stage_spotlight.glb', title: 'Stage Spotlight', author: 'JOT4ROO', handle: 'jot4roo', url: 'https://sketchfab.com/3d-models/stage-spotlight-6a9fae0deff849619a5d6f1e08bfaa0e' },
  { file: 'hifi_stack.glb', title: 'Vintage Stereo Hi-Fi Stack w/ Speakers', author: 'Glowbox 3D', handle: 'ra3id', url: 'https://sketchfab.com/3d-models/vintage-stereo-hi-fi-stack-w-speakers-31f5862ac47b436f8db70f8aa47d2b07' },
  // v2.2 additions
  { file: 'fps_arms_remington.glb', title: 'FPS Arms remington (shotgun)', author: 'Cransh', handle: 'cransh', url: 'https://sketchfab.com/', anim: 'Idle · Walk · Shot · Reload' },
  { file: 'br_screens_console.glb', title: 'Buckshot Roulette Screens, Systems, Devices', author: 'Razribx', handle: 'razribx', url: 'https://sketchfab.com/' },
  { file: 'br_waiver_numpad.glb', title: 'Release Of Liability & Numpad', author: 'Razribx', handle: 'razribx', url: 'https://sketchfab.com/' },
  { file: 'br_dealer_3d.glb', title: 'The Dealer (Low Poly) - Buckshot Roulette (calm & damaged 3D heads + VibaPop hands)', author: 'VibaPop', handle: 'vibapop', url: 'https://sketchfab.com/3d-models/the-dealer-low-poly-buckshot-roulette-b85a059a87264991907ebfc7cdbe98d0' },
  { file: 'br_table.glb', title: 'Buckshot Roulette Table (moving tabletop · recessed pits · built-in TV)', author: 'mihirdoesvfx', handle: 'mihirdoesvfx', url: 'https://sketchfab.com/3d-models/buckshot-roulette-table-3d-model-b278e1f4bc334616bd9cf27073e9283c', license: 'CC BY-NC 4.0 (비영리 개인 프로젝트)' },
  { file: 'br_defibrillator.glb', title: 'Buckshot Roulette Defibrillator', author: 'Infrared', handle: 'infrared', url: 'https://sketchfab.com/', license: 'Free Standard' },
  // v2.8 additions — multiplayer Jammer · Remote · Expired Medicine (CC BY 4.0, Sketchfab)
  { file: 'assets/3d/jammer.glb', title: 'Signal Jammer {Draft}', author: 'AspectStudios', handle: 'aspectstudios', url: 'https://sketchfab.com/3d-models/signal-jammer-draft', license: 'CC BY 4.0' },
  { file: 'assets/3d/remote.glb', title: "90's TV Remote", author: 'KhalifaAdam96', handle: 'khalifaadam96', url: 'https://sketchfab.com/3d-models/90s-tv-remote', license: 'CC BY 4.0' },
  { file: 'assets/3d/pill_bottle.glb', title: 'Pill Bottle', author: 'stfuaahil', handle: 'stfuaahil', url: 'https://sketchfab.com/3d-models/pill-bottle', license: 'CC BY 4.0' },
  // v2.7 additions — 3D ATM bank machine (BatOnDrugs, CC BY 4.0) + Simply Expressive emotes (CC0, SplendidJams)
  { file: 'assets/3d/atm_machine.glb', title: 'Game ready dystopian gritty cash machine (ATM)', author: 'BatOnDrugs', handle: 'batondrugs', url: 'https://sketchfab.com/3d-models/game-ready-dystopian-gritty-cash-machine-atm-2c6c8a7a6e0e45e1a5b0c6b7d8e9f0a1', license: 'CC BY 4.0' },
  { file: 'assets/emotes/*', title: 'Simply Expressive — 2D Emotion Button/Icon Pack (24 emotions × 3 packs)', author: 'SplendidJams', handle: 'splendidjams', url: 'https://opengameart.org/content/simply-expressive-72-emotion-buttonsicons', license: 'CC0' },
  // v2.6/v2.7 additions — HD classic playing-card faces + 3 paid themes (vintage parchment / rose noir / dark cyber) re-rendered from the CC0 public-domain SVG deck (Wikimedia Commons)
  { file: 'assets/3d/playing_cards_52.glb', title: 'Public domain playing cards (52 SVG cards + card back)', author: 'AustinGabriel64 (Wikimedia Commons)', handle: 'wikimedia', url: 'https://commons.wikimedia.org/wiki/Category:Public_domain_playing_cards', license: 'CC0' },
  // v2.9.1 additions — clean low-poly hard-surface cash briefcase (CC BY 4.0, Sketchfab)
  { file: 'assets/3d/cash_briefcase.glb', title: 'briefcase_with_money_low_poly_game_ready', author: 'tech.service.allwe', handle: 'tech.service.allwe', url: 'https://sketchfab.com/3d-models/briefcase-with-money-low-poly-game-ready-8cf9e71ba4c34ddaa4157bbe929e1197', license: 'CC BY 4.0' },
  // v3.0 additions — 11 ITEM SKIN .glb (web-optimised WebP) · Sketchfab
  { file: 'assets/3d/items/skin_magnifier_vintage.glb', title: 'Vintage Magnifying Glass', author: 'Ponam (@poonyamano)', handle: 'poonyamano', url: 'https://sketchfab.com/3d-models/vintage-magnifying-glass-a086778f689940f090368b55bd1dd7ac', license: 'CC BY 4.0' },
  { file: 'assets/3d/items/skin_saw_rusted.glb', title: 'Hacksaw', author: 'bogdanzloy20280', handle: 'bogdanzloy20280', url: 'https://sketchfab.com/3d-models/hacksaw-f82265833be44943b6f2d7bbbc1e3b26', license: 'CC BY 4.0' },
  { file: 'assets/3d/items/skin_phone_nokia.glb', title: 'Nokia 2720 Flip', author: 'Mifu Saja (@mifusaja)', handle: 'mifusaja', url: 'https://sketchfab.com/3d-models/nokia-2720-flip-ea1087b7468446a5b4bd182cefd4c047', license: 'CC BY 4.0' },
  { file: 'assets/3d/items/skin_medkit_tactical.glb', title: 'Tactical FIRST AID KIT', author: 'Ruslan Koschey (@ruskoschey)', handle: 'ruskoschey', url: 'https://sketchfab.com/3d-models/tactical-first-aid-kit-011c33c121284bc88bb765a85511dae1', license: 'CC BY 4.0' },
  { file: 'assets/3d/items/skin_jammer_tactical_radio.glb', title: 'Walkie-Talkie - Retro Tactical Radio Prop', author: 'ARTEL_3D_STUDIO', handle: 'artel3dstudio', url: 'https://sketchfab.com/3d-models/walkie-talkie-retro-tactical-radio-prop-3df31ccdcc52449f91a336b414f7f4e3', license: 'CC BY 4.0' },
  { file: 'assets/3d/items/skin_drink_metal_can.glb', title: 'Soda Can', author: 'SammyTheBest', handle: 'sammythebest', url: 'https://sketchfab.com/3d-models/soda-can-f91068e995a343c18a68a0134ffc284f', license: 'CC BY 4.0' },
  { file: 'assets/3d/items/skin_cuffs_police.glb', title: 'Modern Police Handcuffs (West Midlands Police Museum scan)', author: 'Mathew Randall (@mat_r) · Birmingham City University Fashion Police project', handle: 'mat_r', url: 'https://sketchfab.com/3d-models/modern-police-handcuffs-24d2953a4f1b4762ae77e57b26029ed1', license: 'CC BY-SA 4.0' },
  { file: 'assets/3d/items/skin_adrenaline_syringe.glb', title: 'Medical Syringe', author: 'Alexander Troianovskyi (@AlexOlTroi)', handle: 'AlexOlTroi', url: 'https://sketchfab.com/3d-models/medical-syringe-22e711221a094a48a6ffe826d3fd6185', license: 'CC BY 4.0' },
  { file: 'assets/3d/items/skin_pill_prescription.glb', title: 'Prescription Pill Bottle', author: '3Dexter (@3Dexter3D)', handle: '3Dexter3D', url: 'https://sketchfab.com/3d-models/prescription-pill-bottle-b06f10f8b7b64973ba8ecca08e28ee8a', license: 'CC BY 4.0' },
  { file: 'assets/3d/items/skin_inverter_switchboard.glb', title: 'Modular Industrial Electrical Switchboard', author: 'SNAR (@readmftah517)', handle: 'readmftah517', url: 'https://sketchfab.com/3d-models/modular-industrial-electrical-switchboard-31b3fa1beafd42a6ba73a83631bc38de', license: 'CC BY 4.0' },
  { file: 'assets/3d/items/skin_remote_m57.glb', title: 'Detonator M57 Free', author: 'jmarcos28', handle: 'jmarcos28', url: 'https://sketchfab.com/3d-models/detonator-m57-free-661e6a199eca49bbae21827df030a096', license: 'CC BY 4.0' },
  // v3.0 VFX — Kenney Particle Pack sprites (spark / flare / trace) used by the 1st-person item motions (#35670)
  { file: 'assets/vfx/item/spark_01.webp', title: 'Kenney Particle Pack — spark_01', author: 'Kenney (kenney.nl)', handle: 'kenney', url: 'https://kenney.nl/assets/particle-pack', license: 'CC0 1.0' },
  { file: 'assets/vfx/item/spark_03.webp', title: 'Kenney Particle Pack — spark_03', author: 'Kenney (kenney.nl)', handle: 'kenney', url: 'https://kenney.nl/assets/particle-pack', license: 'CC0 1.0' },
  { file: 'assets/vfx/item/spark_05.webp', title: 'Kenney Particle Pack — spark_05', author: 'Kenney (kenney.nl)', handle: 'kenney', url: 'https://kenney.nl/assets/particle-pack', license: 'CC0 1.0' },
  { file: 'assets/vfx/item/flare_01.webp', title: 'Kenney Particle Pack — flare_01', author: 'Kenney (kenney.nl)', handle: 'kenney', url: 'https://kenney.nl/assets/particle-pack', license: 'CC0 1.0' },
  { file: 'assets/vfx/item/trace_03.webp', title: 'Kenney Particle Pack — trace_03', author: 'Kenney (kenney.nl)', handle: 'kenney', url: 'https://kenney.nl/assets/particle-pack', license: 'CC0 1.0' },
  { file: 'assets/vfx/item/trace_05.webp', title: 'Kenney Particle Pack — trace_05', author: 'Kenney (kenney.nl)', handle: 'kenney', url: 'https://kenney.nl/assets/particle-pack', license: 'CC0 1.0' },
  // v2.5 additions — real $100 bill print for the victory cash briefcase (public domain, U.S. Bureau of Engraving & Printing)
  { file: 'assets/3d/textures/cash_100.webp', title: 'Obverse of the series 2013 $100 Federal Reserve Note', author: 'U.S. Bureau of Engraving and Printing (Wikimedia Commons)', handle: 'wikimedia', url: 'https://commons.wikimedia.org/wiki/File:Obverse_of_the_series_2013_$100_Federal_Reserve_Note.jpg', license: 'Public Domain' },
  // v2.9 additions — CC0 real money / chip settlement SFX (OpenGameArt): purchase chime · 12 coins · 19 casino chips
  { file: 'assets/sfx/snd_purchase.mp3', title: 'Purchasing Sound Effect — purchase / cash-register chime (loudnorm)', author: 'Spring Spring', handle: 'springspring', url: 'https://opengameart.org/content/purchasing-sound-effect', license: 'CC0' },
  { file: 'assets/sfx/coin_01~12.mp3', title: '12 Coin Sound Effects — real recorded coin drops / rolls (loudnorm)', author: 'StarNinjas', handle: 'starninjas', url: 'https://opengameart.org/content/12-coin-sound-effects', license: 'CC0' },
  { file: 'assets/sfx/chip_lay / chips_stack / chips_collide / chips_handle', title: '54 Casino Sound Effects — cards, dice, chips (chip-lay · chips-stack · chips-collide · chips-handle, loudnorm)', author: 'Kenney (www.kenney.nl)', handle: 'kenney', url: 'https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips', license: 'CC0' },
  // v3.1/v3.2 additions — victory briefcase outro BGM: 100% Corrupt Data Stream (CC0) · leading section trimmed to the 28.5 s main drop + 0.6 s fade-in (#36691)
  { file: 'assets/sfx/bgm_victory_1.mp3', title: 'Corrupt Data Stream — victory briefcase outro BGM (Dark Sci-Fi Audio Pack · 19.0 s synth drop trim · 100% solo)', author: 'Tsorthan Grove', handle: 'tsorthangrove', url: 'https://opengameart.org/content/dark-sci-fi-audio-pack', license: 'CC0' },
  // v3.2 additions — HP 1 vs 1 heartbeat tension loop (CC0, OpenGameArt)
  { file: 'assets/sfx/heartbeat_tense_slow.mp3 · heartbeat_tense_fast.mp3', title: 'Heartbeat sounds — slow / fast reverb heartbeat loop (HP 1 vs 1 suspense)', author: 'bart — Heartbeat sounds (CC0)', handle: 'bart', url: 'https://opengameart.org/content/heartbeat-sounds', license: 'CC0' },
  // v3.2 additions — R3 HP ≤ 2 HP OFFLINE power-down SFX (CC0, OpenGameArt)
  { file: 'assets/sfx/breaker_off.mp3', title: 'Circuit breaker — switch off (heavy breaker thunk)', author: 'CleytonKauffman — Circuit breaker (CC0)', handle: 'cleytonkauffman', url: 'https://opengameart.org/content/circuit-breaker', license: 'CC0' },
  { file: 'assets/sfx/machine_power_off.mp3', title: 'Machine shutting down — power off (R3 HP OFFLINE)', author: 'Cough-E — Machine shutting down (CC0)', handle: 'cough-e', url: 'https://opengameart.org/content/machine-shutting-down', license: 'CC0' },
  // v3.2.1 additions — high-resolution CC0 CARD SKIN backs (512×716 WebP): BdRGames vector SVG deck backs · Cethiel Dark Cosmic card backs
  { file: 'assets/cards/hd/classic/back.webp · assets/cards/hd/fantasy/back.webp', title: 'BdRGames — Playing cards back vector svg (Design 3 · blue / red rosette)', author: 'BdRGames — Playing cards back vector svg (CC0)', handle: 'bdrgames', url: 'https://opengameart.org/content/playing-cards-back-vector-svg', license: 'CC0' },
  { file: 'assets/cards/hd/anime/back.webp · assets/cards/hd/cyberpunk/back.webp', title: 'Cethiel — Fantasy Card - Dark Cosmic (card back 0 / 1)', author: 'Cethiel — Fantasy Card - Dark Cosmic (CC0)', handle: 'cethiel', url: 'https://opengameart.org/content/fantasy-card-dark-cosmic', license: 'CC0' },
  // v3.5.1 additions — razor-sharp CARD SKIN fronts (512×716 WebP): public-domain vector deck + CC0 paper/sakura textures
  { file: 'assets/cards/hd/*/<rank>_of_<suit>.webp', title: 'Vector Playing Cards — 52-card lossless SVG deck (Byron Knoll 원본 · notpeter 배포) → 512×716 벡터 렌더 카드 앞면', author: 'notpeter / Byron Knoll — Vector-Playing-Cards (Public Domain)', handle: 'notpeter', url: 'https://github.com/notpeter/Vector-Playing-Cards', license: 'Public Domain' },
  { file: 'assets/cards/hd/fantasy/*.webp (paper texture)', title: 'Old Parchment Paper — 빈티지 양피지 카드 종이 질감', author: 'Downdate — Old Parchment Paper (CC0)', handle: 'downdate', url: 'https://opengameart.org/content/old-parchment-paper', license: 'CC0' },
  { file: 'assets/cards/hd/anime/*.webp (paper texture)', title: 'Cherry blossom against blue sky (Unsplash → Wikimedia Commons) — 애니 파스텔 벚꽃 카드 종이 질감', author: 'Unsplash contributor (Wikimedia Commons)', handle: 'wikimedia', url: 'https://commons.wikimedia.org/wiki/File:Cherry_blossom_against_blue_sky_(Unsplash).jpg', license: 'CC0' },
  { file: 'assets/cards/hd/cyberpunk/*.webp (paper texture)', title: 'Cethiel — Fantasy Card - Dark Cosmic (cosmic_back_0) — 다크 사이버 카드 성운 질감', author: 'Cethiel — Fantasy Card - Dark Cosmic (CC0)', handle: 'cethiel', url: 'https://opengameart.org/content/fantasy-card-dark-cosmic', license: 'CC0' },
  // v3.4 additions — DAILY JACKPOT 777 slot machine + 3 basement room themes + 13 rendered 3D avatars (Sketchfab CC BY 4.0, WebP 경량화) · 36 title banners (CC0) · 15 jackpot SFX (CC0)
  { file: 'assets/3d/slot_machine.glb', title: 'Vintage Slot Machine (1024px WebP 경량화)', author: 'doomsentinel', handle: 'doomsentinel', url: 'https://sketchfab.com/3d-models/vintage-slot-machine-d8b3751f503d4b70ac7dc4a3e4b55bb2', license: 'CC BY 4.0' },
  { file: 'assets/rooms/warehouse.glb', title: 'Abandoned Warehouse - Interior Scene (데시메이션 · 512px WebP 경량화)', author: 'Aurélien Martel', handle: 'aurelien_martel', url: 'https://sketchfab.com/3d-models/abandoned-warehouse-interior-scene-1d5285f2e0fd4211a27c8042496d5959', license: 'CC BY 4.0' },
  { file: 'assets/rooms/bunker.glb', title: 'Underground Bunker (내부 추출 · 데시메이션 · 512px WebP 경량화)', author: 'Bohdan Lvov', handle: 'ostapblendercg', url: 'https://sketchfab.com/3d-models/underground-bunker-720d2958484345d7b535554e14122b5c', license: 'CC BY 4.0' },
  { file: 'assets/rooms/wine_cellar.glb', title: 'Wine cellar (데시메이션 · 1024px WebP 경량화)', author: 'likeonions', handle: 'likeonions', url: 'https://sketchfab.com/3d-models/wine-cellar-92ae1407e16b432ca053aa6b99bf8020', license: 'CC BY 4.0' },
  { file: 'assets/avatars/av_futuristic_helmet.webp', title: 'Futuristic helmet (3D 렌더 → 512×512 WebP 아바타)', author: 'Dooms5555', handle: 'Dooms5555', url: 'https://sketchfab.com/3d-models/futuristic-helmet-8ebef67349894af584f98870beeeef21', license: 'CC BY 4.0' },
  { file: 'assets/avatars/av_mech_droid.webp', title: 'Sci-Fi Mech Helmet | Battle Droid | Game Ready (3D 렌더 → 512×512 WebP 아바타)', author: 'UNREAL JOELAB', handle: 'Unreal_Joelab', url: 'https://sketchfab.com/3d-models/sci-fi-mech-helmet-battle-droid-game-ready-30bcb364d1064dc38f93c1569ab1b290', license: 'CC BY 4.0' },
  { file: 'assets/avatars/av_venetian_mask.webp', title: 'Venetian Mask 1 (3D 렌더 → 512×512 WebP 아바타)', author: 'TetraVision', handle: 'TetraVision', url: 'https://sketchfab.com/3d-models/venetian-mask-1-df7119ee12c64cbe9c82e255c9471919', license: 'CC BY 4.0' },
  { file: 'assets/avatars/av_kitsune_01~10.webp', title: 'A set of kitsune masks (3D 렌더 → 512×512 WebP 아바타 10종)', author: 'Nikroom_Kekandos', handle: 'Nikroom_Kekandos', url: 'https://sketchfab.com/3d-models/a-set-of-kitsune-masks-f9f7f862a8f24a32bdc6957e593a3251', license: 'CC BY 4.0' },
  { file: 'assets/titles/*.webp', title: 'Horror Texture Pack (512×512) · Seamless Space Backgrounds (1024×1024) — 칭호 카드 배너 36종', author: 'Screaming Brain Studios', handle: 'screamingbrainstudios', url: 'https://opengameart.org/content/horror-texture-pack', license: 'CC0' },
  { file: 'assets/sfx/jp_*.mp3', title: '100 CC0 SFX — 잭팟 릴 정지 · 틱 · 벨 · 레버 (loudnorm)', author: 'rubberduck', handle: 'rubberduck', url: 'https://opengameart.org/content/100-cc0-sfx', license: 'CC0' },
  { file: 'assets/sfx/jp_*.mp3', title: 'Mechanical Sounds — 잭팟 레버 · 기계 루프 (loudnorm)', author: 'BMacZero', handle: 'bmaczero', url: 'https://opengameart.org/content/mechanical-sounds', license: 'CC0' },
  { file: 'assets/sfx/jp_coin.mp3', title: 'Coin Drop — 잭팟 코인 (loudnorm)', author: 'Vinrax', handle: 'vinrax', url: 'https://opengameart.org/content/coin-drop', license: 'CC0' },
];

export function openCreditsModal() {
  const rows = CREDITS.map(
    (c) => `<li class="cr-row">
      <span class="cr-ic">3D</span>
      <div class="cr-txt">
        <b>${esc(c.title)}</b>
        <small>by <a href="${c.url}" target="_blank" rel="noopener noreferrer">${esc(c.author)}</a> · <span class="en">${esc(c.license || 'CC BY 4.0')}</span> · <code>${esc(c.file)}</code>${c.anim ? ` · <span class="en">${esc(c.anim)}</span>` : ''}</small>
      </div>
    </li>`
  ).join('');
  openModal({
    title: 'CREDITS <span class="modal-kr">크레딧</span>',
    sub: '3D 모델 · CC BY 4.0 / CC BY-NC 4.0 (Sketchfab) — 텍스처는 경량화를 위해 리사이즈·WebP 변환했습니다.',
    html: `<div class="credits-card">
      <p class="cr-note">BUCKSHOT ROULETTE의 3D 테이블은 아래 아티스트의 Sketchfab 모델을 <b>CC BY 4.0</b> 라이선스로 사용하며, 원본 모델·텍스처를 웹용으로 최적화했습니다. 각 아티스트의 원본 페이지에서 라이선스 전문을 확인할 수 있습니다.</p>
      <ul class="cr-list">${rows}</ul>
      <div class="cr-sfx"><b>VFX · FOLEY AUDIO</b> <span>발사 연기는 Kenney <b>smokeParticleAssets</b> (CC0) · 탄화 섬광은 leftshoe18 <b>muzzleFlash0</b> (CC0) 스프라이트를 WebP로 변환해 사용했습니다. 효과음은 CC0 퍼블릭 도메인 실녹음 팩(샷건 · 유리 · 금속 · 도구 · 수갑 · 쇠톱 · 심박 · 전기 충격)만 사용하며(신스는 파일 로드 실패 시 비상 용도로만), <code>assets/sfx/</code>에 ffmpeg 라우드니스 정규화 후 보관합니다. v2.9 돈·칩 정산음은 Spring Spring <b>Purchasing Sound Effect</b> · StarNinjas <b>12 Coin Sound Effects</b> · Kenney <b>Casino Audio</b> (모두 OpenGameArt CC0)의 실녹음을 ffmpeg <code>loudnorm</code> 후 탑재했습니다.</span></div>
      <p class="cr-foot">BUCKSHOT ROULETTE v3.0 · 100% 가상 칩 전용 아케이드 · 실제 화폐·결제·환전 없음<br><small>테이블 모델(br_table.glb)은 CC BY-NC 4.0 — 비영리 개인 프로젝트에서만 사용합니다. v3.0 ITEM SKIN 11종은 Sketchfab CC BY 4.0(경찰 수갑 1종 CC BY-SA 4.0)을 WebP 경량화해 사용했고, 모션 스파크·플레어 스프라이트는 Kenney Particle Pack(CC0)입니다.<br>v3.2.1 CARD SKIN 4종 카드 뒷면은 OpenGameArt CC0 — <b>BdRGames</b> Playing cards back vector svg(클래식·빈티지 로제트) · <b>Cethiel</b> Fantasy Card - Dark Cosmic(애니·다크 사이버)를 512×716 WebP로 렌더링해 사용했습니다.<br>v3.5.1 CARD SKIN 카드 앞면은 퍼블릭 도메인 벡터 덱 <b>Vector-Playing-Cards</b>(notpeter · Byron Knoll) 52장을 512×716으로 렌더링하고, 빈티지 양피지는 <b>Downdate</b> Old Parchment Paper(CC0), 애니는 Wikimedia Commons <b>Cherry blossom against blue sky</b>(CC0), 다크 사이버는 <b>Cethiel</b> Dark Cosmic(CC0) 질감 위에 테마 색·테두리·문양을 합성했습니다.<br>v3.2.2 보급 상자는 <b>lil_bentley</b>의 Soviet Weapons Ammo Crate Box Animated(CC BY 4.0)를 WebP 경량화(0.68 MB)해 사용했고, 안쪽 소총(carbines)은 숨김 처리했습니다.</small></p>
    </div>`,
    panelCls: 'modal-credits',
    actions: [{ label: '닫기', cls: 'btn-gold' }],
  });
}
