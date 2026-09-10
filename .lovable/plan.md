# Убрать строку «Then $29.99 every 3 months» из формы Stripe

## Почему так

Строка «Then ...» — это не наш текст: Stripe Checkout автоматически рисует период продления для рекуррентной позиции в заказе. Настройки «скрыть строку» у Stripe нет. Убрать её можно только перестроив схему оплаты — как у PDF Guru на скрине: чекаут = разовый платёж на интро-сумму (только «Total today»), а подписка с продлением создаётся уже после успешной оплаты, на сервере.

## Что меняем

Только платёжная механика на сервере. Вёрстка чекаута и disclosure-блок внизу уже готовы и не трогаются. Пейволл не трогаем.

1. **`createIntroCheckout` (`src/lib/payments/payments.functions.ts`)**
   - Режим сессии: `mode: "payment"` вместо `mode: "subscription"`.
   - Позиции: только интро-цена (`ensureIntroPrice`) — в форме останется один «Total: $6.99» без строки про продление.
   - Карта сохраняется для будущих списаний: `payment_intent_data: { setup_future_usage: "off_session", description: <название продукта> }`.
   - Метаданные (planCode, bookSlug, tradition, readerName) — как сейчас.
   - `managed_payments` оставляем; проверить в песочнице совместимость с `setup_future_usage` (по списку конфликтов конфликта нет, но проверяем фактом).

2. **Создание подписки после оплаты** — в `fulfillPurchase` (`src/lib/product/purchase.server.ts`) или рядом, вызывается и из `finalizePurchase`, и из webhook:
   - После успешной оплаты: достаём сохранённый способ оплаты с PaymentIntent, ставим его дефолтным на клиенте.
   - Создаём подписку: `stripe.subscriptions.create({ customer, items: [renewalPrice], trial_period_days: plan.introDays, default_payment_method, off_session: true, metadata })`.
   - Идемпотентность: по `providerSubscriptionId` / metadata — не создавать дубль при повторном вызове (finalize + webhook).

3. **Webhook (`src/routes/api/public/payments/webhook.ts`)** — при необходимости расширить: то же создание подписки, если пользователь закрыл вкладку до finalize.

## Проверка

- `bunx tsgo` + `bun run build`.
- Песочница, карта 4242: в форме нет строки «Then ...», только Total сегодня; после оплаты в Stripe появляется подписка с триалом на introDays и правильной ценой продления; доступ в продукт выдан; повторный finalize не плодит подписки.
- Все 3 тарифа.

## Риски

- Схема «подписка после оплаты» чуть сложнее отлаживать (два шага вместо одного) — закрывается идемпотентностью и webhook.
- Если `managed_payments` всё же конфликтует с `setup_future_usage` (проверим в песочнице), вариант-фолбэк: создать SetupIntent/подписку вручную или смириться со строкой — решение зафиксируем по факту теста.
