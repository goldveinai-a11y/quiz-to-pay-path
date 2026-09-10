# Чекаут: disclosure автопродления внизу, как у PDF Guru

## Что делаем

Только `/checkout`. Пейволл (`/result`) не трогаем.

1. **Убрать строку под ценой в шапке чекаута**
   Сейчас под `$6.99` выводится «Then $29.99 every 3 months». Эту строку удаляем. В шапке остаётся: «1-week access · $6.99 today · cancel any time» и сумма.

2. **Добавить блок мелкого текста внизу чекаута** (под Stripe-формой), по образцу PDF Guru:
   - Серая строка с иконкой замка: «Pay fast & secure».
   - Мелкий серый текст: согласие с Terms и Privacy Policy (ссылки), условие автопродления с конкретными цифрами из выбранного тарифа — например: «if you don't cancel before the end of the 1-week intro period, you will automatically be charged $29.99 every 3 months unless you cancel your subscription», плюс ссылки Subscription/Refund Policy.
   - Цифры и периодичность берутся из `getAccessPlan(plan)` — один источник правды, работает для всех трёх тарифов (1 week / 1 month / 3 months).

3. **Stripe-форму не менять** — только наш текст вокруг неё.

## Файлы

- `src/routes/checkout.tsx` — удалить строку «Then ...», добавить disclosure-блок под формой.
- `src/lib/product/pricing.ts` — при необходимости добавить поле с текстом renewal (intro length, сумма, период) в `AccessPlan`, если его ещё нет в нужном виде.

## Проверка

- `bunx tsgo` + `bun run build`.
- Playwright, мобильный viewport: все 3 тарифа — цена вверху без строки «Then ...», внизу мелкий текст с правильной суммой и периодом автопродления.
