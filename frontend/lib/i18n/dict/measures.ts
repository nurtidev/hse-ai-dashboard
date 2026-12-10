import { defineDict } from "../types";

/**
 * Меры: общие строки (MeasureDialog, CreateMeasureButton, статусы, источники, тосты)
 * и раздел «Меры» (/measures). Ключи dialog.*, field.*, owner.*, status.*, source.*, action.*,
 * error.*, toast.* использует каркас — не переименовывать; ключи экрана добавляются рядом.
 */
export default defineDict({
  ru: {
    title: "Меры",
    subtitle: "Что мы делаем с тем, что требует внимания, и что уже сделано",

    "dialog.createTitle": "Новая мера",
    "dialog.editTitle": "Мера",
    "dialog.description": "Что сделать, кто отвечает и к какому сроку.",

    "field.title": "Что сделать",
    "field.titlePlaceholder": "Например: провести внеплановую проверку выдачи СИЗ",
    "field.org": "Организация",
    "field.orgNone": "Без организации",
    "field.owner": "Ответственный",
    "field.ownerPlaceholder": "Должность или своё название",
    "field.ownerPresets": "Частые варианты",
    "field.due": "Срок",
    "field.status": "Статус",
    "field.result": "Результат",
    "field.resultPlaceholder": "Что сделано и что изменилось",
    "field.source": "Откуда",

    "owner.master": "Мастер участка",
    "owner.engineer": "Инженер по ОТ",
    "owner.contractor": "Руководитель подрядчика",
    "owner.shift": "Начальник смены",

    "status.new": "Новая",
    "status.in_progress": "В работе",
    "status.done": "Выполнена",
    "status.overdue": "Просрочена",

    "source.signal": "Что требует внимания",
    "source.incident": "Происшествие",
    "source.ai": "Предложение ИИ",
    "source.manual": "Добавлена вручную",

    "action.create": "Создать меру",
    "action.save": "Сохранить",
    "action.delete": "Удалить меру",
    "action.confirmDelete": "Точно удалить?",
    "action.open": "Открыть меры",

    "error.titleRequired": "Опишите, что нужно сделать",
    "error.ownerRequired": "Укажите ответственного",
    "error.dueRequired": "Укажите срок",

    "toast.created": "Мера создана",
    "toast.updated": "Мера сохранена",
    "toast.deleted": "Мера удалена",
    "toast.error": "Не удалось сохранить меру. Попробуйте ещё раз.",
    "toast.unavailable": "Раздел «Меры» ещё не подключён к серверу. Попробуйте позже.",
  },
  kk: {
    title: "Шаралар",
    subtitle: "Назар аударатын жайттар бойынша не істеп жатырмыз және не істелді",

    "dialog.createTitle": "Жаңа шара",
    "dialog.editTitle": "Шара",
    "dialog.description": "Не істеу керек, кім жауапты және қай мерзімге дейін.",

    "field.title": "Не істеу керек",
    "field.titlePlaceholder": "Мысалы: ЖҚҚ берілуін жоспардан тыс тексеру",
    "field.org": "Ұйым",
    "field.orgNone": "Ұйымсыз",
    "field.owner": "Жауапты",
    "field.ownerPlaceholder": "Лауазымы немесе өз атауыңыз",
    "field.ownerPresets": "Жиі нұсқалар",
    "field.due": "Мерзімі",
    "field.status": "Мәртебесі",
    "field.result": "Нәтиже",
    "field.resultPlaceholder": "Не істелді және не өзгерді",
    "field.source": "Қайдан",

    "owner.master": "Учаске шебері",
    "owner.engineer": "Еңбекті қорғау инженері",
    "owner.contractor": "Мердігер басшысы",
    "owner.shift": "Ауысым бастығы",

    "status.new": "Жаңа",
    "status.in_progress": "Орындалуда",
    "status.done": "Орындалды",
    "status.overdue": "Мерзімі өткен",

    "source.signal": "Назар аударатын жайт",
    "source.incident": "Оқиға",
    "source.ai": "ЖИ ұсынысы",
    "source.manual": "Қолмен қосылған",

    "action.create": "Шара құру",
    "action.save": "Сақтау",
    "action.delete": "Шараны жою",
    "action.confirmDelete": "Шынымен жою керек пе?",
    "action.open": "Шараларды ашу",

    "error.titleRequired": "Не істеу керектігін жазыңыз",
    "error.ownerRequired": "Жауаптыны көрсетіңіз",
    "error.dueRequired": "Мерзімді көрсетіңіз",

    "toast.created": "Шара құрылды",
    "toast.updated": "Шара сақталды",
    "toast.deleted": "Шара жойылды",
    "toast.error": "Шараны сақтау мүмкін болмады. Қайталап көріңіз.",
    "toast.unavailable": "«Шаралар» бөлімі серверге әлі қосылмаған. Кейінірек көріңіз.",
  },
});
