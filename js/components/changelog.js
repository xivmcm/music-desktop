/**
 * GlassPlayer Changelog & Release Notes Component
 * Compact, glassmorphic modal with version history, theme styling, and zero emojis.
 */
(function(window) {
  'use strict';

  const CHANGELOG_REGISTRY = [
    {
      version: '1.25.0',
      tag: 'v1.25.0',
      date: '24 декабря 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Галерея фонов 2.0, Динамическая капсула (0% FPS Drop), трей, игровые хоткеи и ежедневные удобства',
      categories: [
        {
          id: 'capsule',
          title: 'Динамическая капсула (Dynamic Drop) и Эко-режим',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="16" rx="3.5"/><rect x="8" y="7.2" width="8" height="2.8" rx="1.4" fill="currentColor" stroke="none"/></svg>',
          items: [
            'Новый компактный виджет поверх окон и игр в стиле Dynamic Island / macOS Notch с бесшовными вогнутыми SVG-краями, автоадаптацией в таблетку по углам экрана и плавным раскрытием при наведении.',
            'Игровой Эко-режим: при сворачивании в капсулу главное окно скрывается, останавливаются видеофоны, визуализатор и анимации — без просадок FPS в играх и без дёрганий при перетаскивании.',
            'Полная синхронизация с Visual Studio 2.0: 5 стилей поверхности (Тема, Обложка, OLED, Стекло, Свой фон), Whisper-Slim полоска 120×6 px, Ghost Mode (сквозной клик), строка текста песни, перетаскивание с прилипанием и громкость колесом мыши.'
          ]
        },
        {
          id: 'gallery2',
          title: 'Галерея фонов 2.0 и исправление hot-update',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="10" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect><rect x="14" y="17" width="7" height="4" rx="1.5"></rect></svg>',
          items: [
            'Устранена ошибка загрузки hot-update («No handler registered for bg-gallery-search») — добавлено надёжное подключение модулей и экран быстрого перезапуска.',
            'Подключены Fonwall HD, двухдвижковый Giphy (API + HTML fallback) и умный перевод любых русских и английских запросов с быстрыми тегами, историей поиска и фильтром формата (Все / 16:9 / Вертикальные).'
          ]
        },
        {
          id: 'essentials',
          title: 'Трей, хоткеи и ежедневные функции плеера',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 1v6M12 17v6M4.22 4.22l4.24 4.24M15.54 15.54l4.24 4.24M1 12h6M17 12h6M4.22 19.78l4.24-4.24M15.54 8.46l4.24-4.24"/></svg>',
          items: [
            'Системный трей Windows с управлением воспроизведением, переключением в капсулу и Ghost Mode.',
            'Глобальные медиа-клавиши, игровые хоткеи (Alt+Shift+P/Left/Right/L/C/G) и внутрипрограммные шорткаты с памяткой по клавише «?».',
            'Кнопка отключения звука и регулировка колесом мыши, таймер сна с плавным затуханием, 3-режимный повтор (Выкл / Все / 1 трек), контекстное меню трека («Играть следующим», «В очередь»), выбор устройства вывода звука и восстановление последней сессии.',
            'Плавное перетаскивание окон без дрожания (DPI-safe drag), кадрирование живых LIVE-видео/GIF фонов и переключение устройства вывода звука через Web Audio AudioContext.setSinkId.'
          ]
        }
      ]
    },
    {
      version: '1.24.1',
      tag: 'v1.24.1',
      date: '24 декабря 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Огромная онлайн-база обоев и GIF из 7 источников с настоящей бесконечной прокруткой',
      categories: [
        {
          id: 'gallery',
          title: 'Расширенный поиск из 7 живых источников',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="10" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect><rect x="14" y="17" width="7" height="4" rx="1.5"></rect></svg>',
          items: [
            'Подключены GoodFon (родной поиск на русском и английском по миллионам HD/4K обоев), MoeWalls, Yande.re, Konachan с умным подбором тегов, Wallpapers.com, Giphy, Tenor и Sakugabooru.',
            'Настоящий бесконечный скролл в стиле Pinterest: новые карточки плавно догружаются в самые короткие колонки без прыжков прокрутки (до 50 страниц по запросу).',
            'Убран тихий откат к демо-карточкам при ошибке сети, добавлен индикатор активных источников и автоматический fallback при скачивании оригиналов.'
          ]
        }
      ]
    },
    {
      version: '1.24.0',
      tag: 'v1.24.0',
      date: '24 декабря 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Онлайн-галерея фонов и GIF, полноценный текст внутри плеера и обновлённые векторные иконки',
      categories: [
        {
          id: 'gallery',
          title: 'Онлайн-галерея фонов, GIF и живых видео',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="10" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect><rect x="14" y="17" width="7" height="4" rx="1.5"></rect></svg>',
          items: [
            'Добавлена Pinterest-подобная галерея прямо в Visual Studio 2.0 и мини-плеере: поиск на русском и английском, фильтры (Все, Только GIF, Обои HD/4K, Живые видео) и подборки (Аниме, Киберпанк, Тёмная эстетика, Lo-Fi, Неон, Природа, Минимал, Пиксель-арт).',
            'Эконом-режим по умолчанию: лёгкие статичные превью в сетке и анимация GIF только при наведении, чтобы не нагружать CPU и память.',
            'Локальная офлайн-библиотека: скачанные фоны и GIF сохраняются на ПК, доступны в разделе «Моя библиотека» с избранным, быстрым применением к плееру/мини-плееру, авто-палитрой и кадрированием.'
          ]
        },
        {
          id: 'lyrics',
          title: 'Полноценная вкладка «Текст» в развёрнутом плеере',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="4"></rect><line x1="7.5" y1="9.5" x2="16.5" y2="9.5"></line><line x1="7.5" y1="13" x2="14" y2="13"></line><line x1="7.5" y1="16.5" x2="11" y2="16.5"></line></svg>',
          items: [
            'Текст песни теперь загружается автоматически прямо внутри панели «Сейчас играет» с плавной подсветкой активной строки и мягкой прокруткой.',
            'Встроенные настройки отображения: переключение режимов (Синхрон / Чтение / Авто-ритм), масштаб шрифта, сдвиг таймкода (±0.25с), быстрый выбор вариантов из LRCLIB/Genius и переход в AI GigaAM.'
          ]
        },
        {
          id: 'icons',
          title: 'Чистые SVG-иконки',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="10" x2="4" y2="14"></line><line x1="8" y1="6.5" x2="8" y2="17.5"></line><line x1="12" y1="3.5" x2="12" y2="20.5"></line><line x1="16" y1="7" x2="16" y2="17"></line><line x1="20" y1="10" x2="20" y2="14"></line></svg>',
          items: [
            'Обновлена иконка кнопки очереди и развёрнутого плеера в нижней панели — теперь она чётко читается рядом с кнопкой текста.',
            'Исправлена иконка «Моя волна» на главной странице и в переключателе режимов: убрана лишняя заливка и добавлена ровная 5-полосная звуковая волна.'
          ]
        }
      ]
    },
    {
      version: '1.23.0',
      tag: 'v1.23.0',
      date: '23 декабря 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Развёрнутый плеер 2026, умная бесконечная «Моя волна 2.0» и плавный мини-плеер без артефактов',
      categories: [
        {
          id: 'wave',
          title: 'Моя волна 2.0 — умный бесконечный поток',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12c2-5 4-5 6 0s4 5 6 0 4-5 6 0"/></svg>',
          items: [
            'Полностью переработанный движок рекомендаций: граф похожих треков SoundCloud (/related), треки любимых исполнителей, вайб-поиск и знакомые хиты с фильтрацией дублей, слишком коротких записей и длинных миксов.',
            'Отдельный экран «Моя волна» с живой аудио-реактивной волной, настройкой вайба (Мой микс, Энергия, Спокойно, Тёмный, Открытия), долей новинок (Новое / Баланс / Знакомое) и живой колонкой «В волне».',
            'Самообучение в реальном времени: лайки и полные прослушивания усиливают направление, быстрые пропуски и кнопка «Не в тему» мягко корректируют поток и скрывают неподходящие треки.'
          ]
        },
        {
          id: 'expanded',
          title: 'Развёрнутый плеер и синхронизация со Studio 2.0',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="17 11 12 6 7 11"></polyline><line x1="5" y1="18" x2="19" y2="18"></line><line x1="5" y1="14" x2="15" y2="14"></line></svg>',
          items: [
            'Клик по нижней панели плеера (или новая кнопка справа) плавно разворачивает современный экран «Сейчас играет» с вкладками «Далее» (очередь с перестановкой и удалением), «Похожие» (добавление следующим треком в 1 клик) и «Текст».',
            'Все новые поверхности полностью синхронизированы с Visual Studio 2.0: поддерживаются тёмные и светлые темы, стили стекла, скругления и динамический цвет обложки.'
          ]
        },
        {
          id: 'miniplayer',
          title: 'Плавный переход мини-плеера и устранение чёрной полосы',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="9" y1="17" x2="15" y2="17"></line><line x1="9" y1="13" x2="15" y2="13"></line></svg>',
          items: [
            'Двухфазная синхронная анимация переключения между мини-плеером и обычным окном: больше никаких растянутых кадров при возврате из мини-плеера.',
            'Устранена чёрная полоса внизу мини-плеера: размер окна теперь фиксируется через min/max без отложенного изменения стилей рамки Windows, а слои фона плотно перекрывают границы окна.'
          ]
        }
      ]
    },
    {
      version: '1.22.2',
      tag: 'v1.22.2',
      date: '23 декабря 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Полное исправление decodeAudioData и горячего обновления для GigaAM v3 и Studio Export',
      categories: [
        {
          id: 'audio',
          title: 'Восстановление HLS fMP4 и воркера GigaAM v3',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>',
          items: [
            'Добавлено автоматическое определение старого main-процесса после горячего обновления: если IPC возвращает fMP4-поток без init.mp4, клиент автоматически собирает init.mp4 + сегменты напрямую (или через бэкенд /api/stream), полностью устраняя ошибку decodeAudioData в GigaAM v3 AI и Studio Export.',
            'Встроен резервный inline Blob Worker для GigaAM v3 на случай недоступности /__gp_ai_models/ai-asr-worker.js без перезапуска приложения.'
          ]
        },
        {
          id: 'updater',
          title: 'Надёжное горячее обновление',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>',
          items: [
            'При изменении main.js или preload.js в hot-update GlassPlayer теперь автоматически перезапускает процесс (app.relaunch), чтобы обновлённый бэкенд-мост и IPC-обработчики вступали в силу сразу.'
          ]
        }
      ]
    },
    {
      version: '1.22.1',
      tag: 'v1.22.1',
      date: '23 декабря 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Исправление HLS fMP4 для GigaAM v3 и Studio Export, мини-плеера, профиля и очереди артиста',
      categories: [
        {
          id: 'audio',
          title: 'GigaAM v3 AI и экспорт Studio FX',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>',
          items: [
            'Добавлена полноценная поддержка SoundCloud HLS v7 fMP4 (#EXT-X-MAP init.mp4), master-плейлистов и демультиплексирования MPEG-TS: устранена ошибка decodeAudioData в локальной нейросети GigaAM v3 и при экспорте ремиксов Studio FX / пресетов.',
            'Общий загрузчик аудио с приоритетом лучших форматов (progressive MP3, HLS AAC 160k), корректное определение расширения (.m4a/.mp3) и безопасный запуск воркера GigaAM v3 через локальный мост.'
          ]
        },
        {
          id: 'ui',
          title: 'Мини-плеер, профили и артисты',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="9" y1="17" x2="15" y2="17"></line><line x1="9" y1="13" x2="15" y2="13"></line></svg>',
          items: [
            'Исправлена вкладка «...» (Дополнительно) в мини-плеере: удалено конфликтующее правило стилей, добавлена плавная замена кнопок управления на стеклянную капсулу без перекрытий.',
            'Плашка профиля пользователя перевёрстана в компактную горизонтальную карточку (вместо высокой вертикальной панели с пустым отступом).',
            'Исправлен баг очереди в профиле исполнителя: клик по любому треку в «Популярных треках», «Всех релизах» и после «Показать ещё» теперь всегда включает именно выбранный трек.'
          ]
        }
      ]
    },
    {
      version: '1.22.0',
      tag: 'v1.22.0',
      date: '23 декабря 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Обновлённый Show Lyrics с GigaAM v3 AI, независимый дизайн мини-плеера и кадрирование фона',
      categories: [
        {
          id: 'lyrics',
          title: 'Show Lyrics 2.0 и локальный AI GigaAM v3',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="4"></rect><line x1="7.5" y1="9.5" x2="16.5" y2="9.5"></line><line x1="7.5" y1="13" x2="14" y2="13"></line></svg>',
          items: [
            'Исправлен парсер Genius с учётом вложенных контейнеров: теперь тексты песен загружаются полностью без обрывов, а также через нативный Chromium-стек без 403-ошибок.',
            'Выдвижная панель «Варианты»: ручной поиск по LRCLIB, Genius и Lyrics.ovh с оценкой совпадения и закреплением выбранного варианта за треком.',
            'Чистый режим чтения по умолчанию (без принудительного авто-ритма), кнопка вкл/выкл автоскролла, степпер сдвига таймкодов (±0.25с), масштаб шрифта, плавающая кнопка возврата к активной строке и новая иконка лирики без эмодзи.',
            'Локальное распознавание русского вокала GigaAM v3 E2E CTC (INT8 ONNX): модель скачивается по требованию пользователя и генерирует синхронизированный LRC-текст офлайн прямо на ПК.'
          ]
        },
        {
          id: 'miniplayer',
          title: 'Независимый мини-плеер, кадрирование фона и полировка',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="9" y1="17" x2="15" y2="17"></line><line x1="9" y1="13" x2="15" y2="13"></line></svg>',
          items: [
            'Отдельная секция «Дизайн мини-плеера» в Visual Studio с живым превью 370×110, режимами фона (Как в плеере, Свой фон, Обложка, Градиент) и независимым размытием без замыливания.',
            'Интерактивный редактор кадрирования (перетаскивание, масштаб 100–250%, сетка третей и макет элементов) как для основных обоев, так и для мини-плеера.',
            'Плавная анимация открытия мини-плеера, сохранение позиции на экране, поповер «...» без наложения на заголовок, синхронизация лайка по activePlayingTrack, строгий hover кнопки закрытия без красной обводки и благородный оттенок лайкнутого сердечка.'
          ]
        }
      ]
    },
    {
      version: '1.21.0',
      tag: 'v1.21.0',
      date: '19 декабря 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Visual Studio 2.0, адаптивный движок контраста и полировка интерфейса',
      categories: [
        {
          id: 'studio',
          title: 'Visual Studio 2.0 — новый редактор тем и кастомизации',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3a9 9 0 1 0 0 18h1.2a2 2 0 0 0 0-4H12a2 2 0 0 1 0-4h5a4 4 0 0 0 4-4c0-3.3-4-6-9-6Z"/></svg>',
          items: [
            'Полностью переработанное двухколоночное пространство Studio с живым предпросмотром интерфейса и индикатором контраста WCAG (AAA / AA) в реальном времени.',
            'Тактильные карточки цветов с HEX-кодами, 8 кураторских дизайнерских палитр, генератор «Гармония», визуальный выбор шрифтов, материалов стекла и стиля верхней панели.',
            'Подбор палитры из загруженных обоев в 1 клик, регулировка размытия обоев, скругления карточек и честная математика прозрачности (0% плотные — 100% стекло).'
          ]
        },
        {
          id: 'design',
          title: 'Обновлённый дизайн, плавные анимации и исправление багов',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>',
          items: [
            'Исправлен адаптивный контраст на светлых и тёмных карточках, переключателях (toggle) и кнопках входа; починен динамический цвет обложки (HEX-экстрактор).',
            'Устранены перенос счётчика прослушиваний на две строки, наложение стрелки карусели на обложку, просвечивание сайдбара и сжатие ползунка громкости.',
            'Исправлены логические ошибки плеера: корректная работа лайков, Discord RPC, скачивания треков и статистики при переключении вкладок, облачная синхронизация токена и очистка таймера карусели.'
          ]
        }
      ]
    },
    {
      version: '1.20.15',
      tag: 'v1.20.15',
      date: '31 октября 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Встроенный Anti-DPI мост для облака, мгновенный список друзей и стабильный WebSocket',
      categories: [
        {
          id: 'presence',
          title: 'Синхронизация Friend Activity и Anti-DPI туннель',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>',
          items: [
            'Встроенный Anti-DPI мост с фрагментацией TLS ClientHello и маршрутизацией через чистые узлы Cloudflare: полное устранение ошибок ERR_CONNECTION_RESET при загрузке списка друзей и поиске пользователей.',
            'Мгновенная инициализация панели друзей при входе в аккаунт с локальным кэшированием взаимных друзей и автоматическим переподключением WebSocket.',
            'Надежная трансляция играющих треков в реальном времени во вкладке Friend Activity и в профиле пользователя.'
          ]
        },
        {
          id: 'security',
          title: 'Защита сессий и отказоустойчивость сети',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>',
          items: [
            'Автоматический многоуровневый фоллбэк запросов (Direct -> Local Anti-DPI Bridge -> Native IPC) без потери авторизации.',
            'Строгая JWT-верификация WebSocket-соединений и мгновенное обновление списка при взаимной подписке.'
          ]
        }
      ]
    },
    {
      version: '1.20.14',
      tag: 'v1.20.14',
      date: '29 октября 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Точные статусы онлайна, трансляция музыки в Friend Activity и защита от фантомных заходов',
      categories: [
        {
          id: 'presence',
          title: 'Синхронизация Friend Activity и статусов прослушивания',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>',
          items: [
            'Надежная трансляция треков: статус прослушивания теперь привязан напрямую к активному треку плеера и больше не сбивается при поиске и навигации по медиатеке.',
            'Мгновенная загрузка активности: при открытии приложения играющие треки взаимных друзей отображаются без задержек ожидания WebSocket.',
            'Музыка в профиле друга: на странице профиля теперь отображается трек, который друг слушает прямо сейчас, с возможностью запустить его в 1 клик.'
          ]
        },
        {
          id: 'security',
          title: 'Криптографическая защита сессий и реактивная дружба',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>',
          items: [
            'Строгая верификация сессий через JWT: устранены фантомные заходы и ложные отображения статуса онлайн.',
            'Мгновенная реактивная дружба: при взаимной подписке друг появляется в боковой панели активности сразу без перезапуска плеера.',
            'Анимированная пульсация точки статуса воспроизведения в панели друзей.'
          ]
        }
      ]
    },
    {
      version: '1.20.13',
      tag: 'v1.20.13',
      date: '24 октября 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Studio Audio Remixer 2.0, экспорт треков с эффектами и стеклянные уведомления',
      categories: [
        {
          id: 'studio',
          title: 'Студия звука и ремиксов 2.0 (Pro Bass, Reverb, 8D, Nightcore)',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>',
          items: [
            'Быстрые пресеты ремиксов в 1 клик: Slowed + Reverb, Nightcore 1.25x, 808 Bass Slam, Lo-Fi Tape и 8D Spatial Audio (360-градусная панорама).',
            'Pro Bass Boost & Soft Clipper: плавный регулятор мощности от 0 до +18 dB, выбор характера баса (Deep Sub 55Hz и Punch Kick 100Hz) и аналоговая сатурация без хрипа.',
            'Настоящая студийная нормализация звука (Dynamics Compressor): автоматическое выравнивание громкости тихих и громких треков.'
          ]
        },
        {
          id: 'export',
          title: 'Экспорт ремиксов и обновленные уведомления Liquid Glass',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>',
          items: [
            'Выбор режима при скачивании трека: сохранение чистого оригинала (MP3) или быстрый оффлайн-рендеринг трека со всеми активными эффектами Studio.',
            'Всплывающие уведомления в стиле жидкого стекла (Liquid Glass), автоматически подстраивающиеся под цвета и свечение вашего конструктора тем.'
          ]
        }
      ]
    },
    {
      version: '1.20.12',
      tag: 'v1.20.12',
      date: '23 октября 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Стабильное сетевое подключение и мгновенные обновления без закрытия окна',
      categories: [
        {
          id: 'network',
          title: 'Сетевой стек и гибридный DNS-резолвер',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>',
          items: [
            'Гибридный режим DNS (automatic DoH + системный DNS Windows): устранена ошибка ERR_NAME_NOT_RESOLVED при подключении к серверам и WebSocket.',
            'Полная совместимость с локальными DNS-фильтрами и сетевыми экранами (AdGuard DNS и др.).'
          ]
        },
        {
          id: 'updater',
          title: 'Система мгновенных обновлений Hot-Update',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>',
          items: [
            'Загрузка сжатых пакетов обновлений (~0.68 МБ) за доли секунды с проверкой целостности SHA-256.',
            'Применение обновлений на лету прямо в открытом окне плеера без его закрытия.'
          ]
        }
      ]
    },
    {
      version: '1.20.11',
      tag: 'v1.20.11',
      date: '23 октября 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Мгновенные модульные обновления без закрытия окна плеера',
      categories: [
        {
          id: 'updater',
          title: 'Мгновенная система Hot-Update и оптимизация сборки',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>',
          items: [
            'Легковесные пакеты обновлений (около 0.7 МБ вместо полной перекачки установщика): загрузка новой версии занимает доли секунды.',
            'Обновление без закрытия плеера: при нажатии «Установить» приложение мгновенно применяет патч прямо в открытом окне.',
            'Криптографическая проверка целостности пакетов по хэшу SHA-256 с автоматическим резервным переключением на полный установщик.',
            'Размер базового установщика Windows сокращен почти вдвое (со 151 МБ до 83 МБ) за счет очистки от неиспользуемых мобильных пакетов.'
          ]
        }
      ]
    },
    {
      version: '1.20.10',
      tag: 'v1.20.10',
      date: '23 октября 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Отказоустойчивый загрузчик обновлений и защита от повреждения файлов',
      categories: [
        {
          id: 'updater',
          title: 'Отказоустойчивость и безопасность загрузчика',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>',
          items: [
            'Безопасное скачивание во временный файл .part: файл переименовывается в .exe только после 100% подтверждения размера.',
            'Устранено ложное удаление файла при переходах по редиректам GitHub Releases.',
            'Таймаут 30 секунд и защита от зависания процесса обновления при нестабильном интернет-соединении.',
            'Валидация источников загрузки: разрешены только доверенные адреса репозитория.',
            'Автоматическая очистка устаревших установочных файлов из временной папки Temp.'
          ]
        }
      ]
    },
    {
      version: '1.20.9',
      tag: 'v1.20.9',
      date: '23 октября 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Бесшовный автоматический перезапуск и информативный апдейтер',
      categories: [
        {
          id: 'updater',
          title: 'Автоматический перезапуск и стабильность апдейтера',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>',
          items: [
            'Автоматический перезапуск: после нажатия «Установить» приложение тихо обновляется в фоне и сразу запускается само.',
            'Устранено зависание установщика: исправлена очистка стека NSIS и гарантированное освобождение файлов.',
            'Отображение версии на плашке: баннер обновления теперь всегда четко указывает номер устанавливаемой версии.',
            'Улучшенное кэширование: уже скачанный установочный файл не скачивается повторно.'
          ]
        }
      ]
    },
    {
      version: '1.20.8',
      tag: 'v1.20.8',
      date: '23 октября 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Мгновенное сетевое присутствие и надежная синхронизация друзей',
      categories: [
        {
          id: 'presence',
          title: 'Сетевой статус и присутствие друзей',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>',
          items: [
            'Исправлено отображение статуса «В сети»: собственный профиль и активные друзья теперь мгновенно отображаются онлайн.',
            'Устранено ложное отключение через 3 минуты: статус привязан к активному соединению сокета без искусственного таймаута.',
            'Мгновенная доставка статусов друзей при запуске приложения без задержки ожидания смены трека.',
            'Фоновое параллельное подключение WebSocket с автоматическим переподключением при пробуждении сервера.'
          ]
        },
        {
          id: 'stability',
          title: 'Стабильность и автоподключение',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>',
          items: [
            'Резервное чтение сохраненных сессий пользователя при холодном старте сервера.',
            'Автоматическое восстановление соединения с сервером при обрыве связи.',
            'Живое обновление карточки профиля в реальном времени при смене статуса друга.'
          ]
        }
      ]
    },
    {
      version: '1.20.7',
      tag: 'v1.20.7',
      date: '18 октября 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Точная аналитика до секунд и устранение ложных статусов «В сети»',
      categories: [
        {
          id: 'stats',
          title: 'Точная аналитика времени звучания (до секунд)',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>',
          items: [
            'Устранена ошибка отображения фиксированных «3 минут» для треков и исполнителей во вкладках за 7 и 30 дней.',
            'Высокоточный расчет звучания каждого трека и артиста с детализацией до секунд (минуты и секунды).',
            'Отображение времени звучания в карточке главного трека, Топ-5 треках и Топ-5 исполнителях.'
          ]
        },
        {
          id: 'social',
          title: 'Статусы друзей и сетевое присутствие',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>',
          items: [
            'Устранен баг фантомного статуса «В сети»: пользователи больше не отображаются активными после закрытия программы.',
            'Автоматическая очистка устаревших сессий при перезапуске сервера и 30-секундный heartbeat-контроль соединений.',
            'Клиентская валидация свежести последней активности для исключения устаревших записей базы данных.'
          ]
        }
      ]
    },
    {
      version: '1.20.6',
      tag: 'v1.20.6',
      date: '18 октября 2026',
      title: 'Что нового в GlassPlayer',
      subtitle: 'Аналитика прослушивания, бесшовный автоапдейтер и умное караоке',
      categories: [
        {
          id: 'stats',
          title: 'Статистика прослушивания (Stats Wrapped)',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>',
          items: [
            'Полноценный аналитический дашборд с фильтрами за всё время, 30 дней и 7 дней.',
            'Hero-карточка главного трека #1 с суммарным временем и запуском в один клик.',
            'Рейтинг Топ-5 треков и исполнителей с прямым переходом в профили артистов.',
            'Честный подсчет времени: секунды начисляются строго во время воспроизведения (на паузе время не идёт).',
            'Исправлен учет зацикленного повтора (loop): каждый полный цикл трека честно засчитывает +1 воспроизведение.',
            'Облачная синхронизация с аккаунтом: защита от стирания данных при очистке кэша с сохранением всех наслушанных часов.'
          ]
        },
        {
          id: 'updater',
          title: 'Бесшовный тихий автоапдейтер',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>',
          items: [
            'Тихая фоновая загрузка обновлений прямо во время прослушивания музыки.',
            'Умное кэширование: приложение проверяет локальный файл и не скачивает 150 МБ заново.',
            'Бесшовный автоматический перезапуск и установка: решена проблема с зависанием фоновых процессов.',
            'Регистрация ярлыков в меню «Пуск» и на рабочем столе для мгновенного поиска в Windows.'
          ]
        },
        {
          id: 'lyrics',
          title: 'Караоке и умные тексты',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>',
          items: [
            'Умная псевдо-синхронизация Genius (Auto-Pacing) для песен без встроенных LRC-меток.',
            'Алгоритм строгой фильтрации ложных совпадений с базы LRCLIB.'
          ]
        },
        {
          id: 'privacy',
          title: 'Приватность и интеграции',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>',
          items: [
            'Настройки приватности: возможность скрыть список избранных треков в профиле от гостей.',
            'Обновленный Discord Rich Presence: кликабельные кнопки перехода на сайт и трек.'
          ]
        },
        {
          id: 'discovery',
          title: 'Моя волна и дискографии',
          icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"></path><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"></path><circle cx="12" cy="12" r="2"></circle><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"></path><path d="M19.1 4.9C23 8.8 23 15.2 19.1 19.1"></path></svg>',
          items: [
            'Оптимизированные бесконечные рекомендации SoundCloud и Spotify с плавной подгрузкой.',
            'Корректная загрузка альбомов и треклистов артистов с правильными обложками.'
          ]
        }
      ]
    }
  ];

  function getAppVersion() {
    return (typeof window !== 'undefined' && window.APP_VERSION) || '1.20.6';
  }

  function getChangelogEntry(version) {
    if (!version) return CHANGELOG_REGISTRY[0];
    const cleanVer = String(version).replace(/^v/, '');
    const found = CHANGELOG_REGISTRY.find(e => e.version === cleanVer);
    return found || CHANGELOG_REGISTRY[0];
  }

  function buildChangelogHTML(entry) {
    const categoriesHTML = (entry.categories || []).map(cat => {
      const itemsHTML = (cat.items || []).map(item => `
        <li class="changelog-item">
          <span class="changelog-bullet" aria-hidden="true"></span>
          <span>${item}</span>
        </li>
      `).join('');

      return `
        <div class="changelog-section">
          <div class="changelog-section-header">
            <span class="changelog-section-icon" aria-hidden="true">${cat.icon || ''}</span>
            <h4 class="changelog-section-title">${cat.title}</h4>
          </div>
          <ul class="changelog-list">
            ${itemsHTML}
          </ul>
        </div>
      `;
    }).join('');

    return `
      <div class="changelog-modal" role="dialog" aria-modal="true" aria-labelledby="changelog-dialog-title">
        <div class="changelog-header">
          <div class="changelog-header-main">
            <div class="changelog-version-row">
              <span class="changelog-version-tag">${entry.tag || ('v' + entry.version)}</span>
              <span class="changelog-release-date">${entry.date || ''}</span>
            </div>
            <h3 id="changelog-dialog-title" class="changelog-title">${entry.title}</h3>
          </div>
        </div>

        <div class="changelog-body">
          ${categoriesHTML}
        </div>

        <div class="changelog-footer">
          <button id="changelog-confirm-btn" class="changelog-primary-btn" type="button">Понятно</button>
        </div>
      </div>
    `;
  }

  function openChangelogModal(version) {
    let overlay = document.getElementById('changelog-modal-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'changelog-modal-overlay';
      document.body.appendChild(overlay);
    }

    const currentVer = version || getAppVersion();
    const entry = getChangelogEntry(currentVer);
    overlay.innerHTML = buildChangelogHTML(entry);

    // Fade-in animation
    requestAnimationFrame(() => {
      overlay.classList.add('visible');
    });

    const close = () => {
      overlay.classList.remove('visible');
      try {
        localStorage.setItem('gp_last_seen_changelog', currentVer);
      } catch (err) {
        // Safe localStorage write
      }
      setTimeout(() => {
        if (overlay && overlay.parentNode) {
          overlay.parentNode.removeChild(overlay);
        }
      }, 300);
    };

    const confirmBtn = overlay.querySelector('#changelog-confirm-btn');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', close);
      confirmBtn.focus();
    }

    // Close when clicking outside modal box
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        close();
      }
    });

    // Close on Escape key
    const escHandler = (e) => {
      if (e.key === 'Escape') {
        window.removeEventListener('keydown', escHandler);
        close();
      }
    };
    window.addEventListener('keydown', escHandler);
  }

  function checkChangelogOnStartup() {
    try {
      const currentVer = getAppVersion();
      const lastSeen = localStorage.getItem('gp_last_seen_changelog');
      if (lastSeen !== currentVer) {
        // Trigger modal smoothly after initial app load so it doesn't stutter window painting
        setTimeout(() => {
          openChangelogModal(currentVer);
        }, 1200);
      }
    } catch (e) {
      console.warn('[Changelog] Startup check error:', e);
    }
  }

  // Exports
  window.GP = window.GP || {};
  window.GP.Components = window.GP.Components || {};
  window.GP.Components.Changelog = {
    openChangelogModal,
    checkChangelogOnStartup,
    CHANGELOG_REGISTRY
  };

  window.openChangelogModal = openChangelogModal;
  window.checkChangelogOnStartup = checkChangelogOnStartup;

  // Auto-run startup check
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', checkChangelogOnStartup);
    } else {
      checkChangelogOnStartup();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
