'use client';

import { useEffect, useState } from 'react';
import { Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import type { LiveEditorContent } from '@/lib/cms/schema';
import { resolveLiveBoxStyle, resolveLiveRichHtml } from '@/lib/cms/live-editor';
import type { MerchandiseCartItem, MerchandiseProduct } from '@/lib/types';
import { calculateCartTotal, formatVariantLabel, getCartItemKey, getShopGridColumns, MERCHANDISE_CART_STORAGE_KEY } from '@/lib/merchandise';
import { cn, formatPrice } from '@/lib/utils';
import { LiveEditableText } from './live-editable-text';
import { LiveResizableBox } from './live-resizable-box';
import { Button } from './ui/button';

interface MerchandiseShopProps {
  products: MerchandiseProduct[];
  isAdmin: boolean;
  liveEditor: LiveEditorContent;
}

export function MerchandiseShop({ products, isAdmin, liveEditor }: MerchandiseShopProps) {
  const [selectedOptions, setSelectedOptions] = useState<Record<string, { size?: string; color?: string; quantity: number }>>(
    Object.fromEntries(
      products.map((product) => [
        product.id,
        {
          size: product.sizes?.[0],
          color: product.colors?.[0],
          quantity: 1,
        },
      ])
    )
  );
  const [cartItems, setCartItems] = useState<MerchandiseCartItem[]>([]);
  const [selectedImages, setSelectedImages] = useState<Record<string, string>>(
    Object.fromEntries(
      products.map((product) => [product.id, product.imageUrl || product.galleryImageUrls?.[0] || ''])
    )
  );

  useEffect(() => {
    try {
      const storedCart = window.localStorage.getItem(MERCHANDISE_CART_STORAGE_KEY);
      if (!storedCart) {
        return;
      }

      const parsed = JSON.parse(storedCart);
      if (!Array.isArray(parsed)) {
        return;
      }

      setCartItems(parsed);
    } catch {
      window.localStorage.removeItem(MERCHANDISE_CART_STORAGE_KEY);
    }
  }, []);

  useEffect(() => {
    window.localStorage.setItem(MERCHANDISE_CART_STORAGE_KEY, JSON.stringify(cartItems));
  }, [cartItems]);

  function handleAddToCart(product: MerchandiseProduct) {
    const selection = selectedOptions[product.id];
    const nextItem: MerchandiseCartItem = {
      productId: product.id,
      quantity: Math.max(1, selection?.quantity || 1),
      size: selection?.size,
      color: selection?.color,
    };

    setCartItems((current) => {
      const existingIndex = current.findIndex((item) => getCartItemKey(item) === getCartItemKey(nextItem));

      if (existingIndex < 0) {
        return [...current, nextItem];
      }

      return current.map((item, index) =>
        index === existingIndex
          ? { ...item, quantity: Math.min(10, item.quantity + nextItem.quantity) }
          : item
      );
    });
  }

  function updateCartQuantity(itemKey: string, quantity: number) {
    setCartItems((current) =>
      current
        .map((item) => (getCartItemKey(item) === itemKey ? { ...item, quantity: Math.max(1, Math.min(10, quantity)) } : item))
        .filter((item) => item.quantity > 0)
    );
  }

  function removeCartItem(itemKey: string) {
    setCartItems((current) => current.filter((item) => getCartItemKey(item) !== itemKey));
  }

  const cartTotal = calculateCartTotal(cartItems, products);
  const wideColumns = getShopGridColumns(products.length);
  // Ohne eigenen Text bleibt der Hinweis im Warenkorb weg – der Standardtext steht schon über dem Shop.
  const cartSupportHtml = resolveLiveRichHtml(liveEditor, 'merchandise.cartSupportText', '');

  return (
    <div className="merchandise-shop @container space-y-10 break-words">
      <section className="section-shell content-box text-left">
        <div className="flex flex-col gap-5 @min-[48rem]:flex-row @min-[48rem]:items-start @min-[48rem]:justify-between">
          <div className="min-w-0">
            {/* Eine Überschrift statt drei Fassungen derselben Aussage (Mini-Überschrift „Warenkorb“, Titel
                „Artikel sammeln und gesammelt zur Kasse gehen“ und derselbe Satz noch einmal im Leerhinweis). */}
            <h2 className="section-title">Warenkorb</h2>
            {isAdmin || cartSupportHtml ? (
            <LiveResizableBox
              boxKey="merchandise.cartSupport.box"
              initialStyle={resolveLiveBoxStyle(liveEditor, 'merchandise.cartSupport.box')}
              isAdmin={isAdmin}
              className="mt-3 max-w-3xl"
            >
              <LiveEditableText
                as="div"
                className="body-copy"
                editorKey="merchandise.cartSupportText"
                initialHtml={cartSupportHtml}
                isAdmin={isAdmin}
                title="Warenkorb Hinweistext"
                normalizeTypography
              />
            </LiveResizableBox>
            ) : null}
          </div>
          <div className="min-w-0 rounded-[1.2rem] border border-[color:var(--color-border)] bg-black/20 px-4 py-4 text-left @min-[48rem]:min-w-72">
            <p className="eyebrow">Zwischensumme</p>
            <p className="mt-2 text-3xl font-black leading-tight text-[color:var(--text-heading)]">{formatPrice(cartTotal)}</p>
            <p className="body-copy mt-2">{cartItems.length} Positionen im Warenkorb</p>
              {cartItems.length > 0 ? (
                <Button href="/merchandise/checkout" className="mt-5 w-full">Zur Kasse</Button>
              ) : (
                <Button className="mt-5 w-full" disabled>Zur Kasse</Button>
              )}
          </div>
        </div>

        {cartItems.length ? (
          <div className="mt-6 space-y-3">
            {cartItems.map((item) => {
              const product = products.find((entry) => entry.id === item.productId);
              if (!product) {
                return null;
              }

              const itemKey = getCartItemKey(item);
              const variantLabel = formatVariantLabel(item);

              return (
                <div key={itemKey} className="flex flex-col gap-4 rounded-[1.2rem] border border-white/10 bg-black/20 px-4 py-4 @min-[48rem]:flex-row @min-[48rem]:items-center @min-[48rem]:justify-between">
                  <div className="min-w-0">
                    <h3 className="card-title">{product.name}</h3>
                    <p className="body-copy mt-1">{variantLabel || 'Standardausführung'}</p>
                    {product.estimatedDeliveryTime ? <p className="body-copy mt-1">Lieferzeit: {product.estimatedDeliveryTime}</p> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center rounded-full border border-[color:var(--color-border)] bg-black/20">
                      <button type="button" onClick={() => updateCartQuantity(itemKey, item.quantity - 1)} className="px-3 py-2 text-[color:var(--color-accent-soft)] transition hover:text-white" aria-label="Menge reduzieren">
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="min-w-10 text-center text-sm font-black text-white">{item.quantity}</span>
                      <button type="button" onClick={() => updateCartQuantity(itemKey, item.quantity + 1)} className="px-3 py-2 text-[color:var(--color-accent-soft)] transition hover:text-white" aria-label="Menge erhöhen">
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-[color:var(--color-muted)]">{formatPrice(product.price)} pro Stück</p>
                      <p className="text-lg font-black text-white">{formatPrice(product.price * item.quantity)}</p>
                    </div>
                    <button type="button" onClick={() => removeCartItem(itemKey)} className="rounded-full border border-red-500/30 p-3 text-red-200 transition hover:bg-red-500/10" aria-label="Artikel entfernen">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-6 rounded-[1.2rem] border border-dashed border-[color:var(--color-border)] px-5 py-6 text-left">
            <p className="body-copy">Ihr Warenkorb ist noch leer. Legen Sie unten die gewünschten Artikel hinein.</p>
          </div>
        )}
      </section>

      {/* Spaltenzahl nach Produktanzahl (siehe getWideColumns): vier Artikel stehen in einer Reihe statt 3 + 1. */}
      <div className={cn('grid gap-6 @min-[36rem]:grid-cols-2', wideColumns === 4 ? '@min-[60rem]:grid-cols-4' : '@min-[60rem]:grid-cols-3')}>
        {products.map((product) => {
          const selection = selectedOptions[product.id];
          const productImages = [product.imageUrl, ...(product.galleryImageUrls || [])].filter((image): image is string => Boolean(image));
          const activeImage = selectedImages[product.id] || productImages[0] || '';

          return (
            // flex-col + flex-1 an der Beschreibung: Auswahlfelder und Button aller Karten einer Reihe
            // stehen auf derselben Höhe, auch wenn Titel oder Beschreibung unterschiedlich lang sind.
            <article key={product.id} className="section-shell flex min-w-0 flex-col p-5 text-left">
              {activeImage ? (
                <div className="mb-5">
                  <div className="overflow-hidden rounded-[1.2rem] border border-white/10 bg-black/20">
                    <img src={activeImage} alt={product.name} className="aspect-square w-full object-cover" />
                  </div>
                  {productImages.length > 1 ? (
                    <div className="mt-3 grid grid-cols-4 gap-2">
                      {productImages.map((image, index) => (
                        <button
                          key={`${product.id}-image-${index}`}
                          type="button"
                          onClick={() => setSelectedImages((current) => ({ ...current, [product.id]: image }))}
                          className={`overflow-hidden rounded-lg border bg-black/20 ${activeImage === image ? 'border-[color:var(--color-accent)]' : 'border-white/10'}`}
                          aria-label={`${product.name} Bild ${index + 1} anzeigen`}
                        >
                          <img src={image} alt={`${product.name} Vorschau ${index + 1}`} className="aspect-square w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {product.badge ? <p className="eyebrow mb-2">{product.badge}</p> : null}
              <h2 className="card-title">{product.name}</h2>
              <p className="mt-2 text-xl font-bold leading-tight text-[color:var(--text-heading)]">{formatPrice(product.price)}</p>

              <p className="body-copy mt-4 flex-1">{product.description}</p>
              {product.estimatedDeliveryTime ? <p className="mt-3 text-sm leading-6 text-[color:var(--text-copy)]">Lieferzeit: {product.estimatedDeliveryTime}</p> : null}

              <div className="mt-5 space-y-4">
                {product.sizes?.length ? (
                  <label className="block">
                    <span className="body-copy mb-2 block font-semibold">Größe</span>
                    <select
                      value={selection?.size || ''}
                      onChange={(event) => setSelectedOptions((current) => ({ ...current, [product.id]: { ...current[product.id], size: event.target.value } }))}
                      className="body-copy min-w-0 w-full rounded-xl border border-[color:var(--color-border)] bg-black px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]"
                    >
                      {product.sizes.map((size) => (
                        <option key={size} value={size} className="bg-black text-white">{size}</option>
                      ))}
                    </select>
                  </label>
                ) : null}

                {product.colors?.length ? (
                  <label className="block">
                    <span className="body-copy mb-2 block font-semibold">Farbe</span>
                    <select
                      value={selection?.color || ''}
                      onChange={(event) => setSelectedOptions((current) => ({ ...current, [product.id]: { ...current[product.id], color: event.target.value } }))}
                      className="body-copy min-w-0 w-full rounded-xl border border-[color:var(--color-border)] bg-black px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]"
                    >
                      {product.colors.map((color) => (
                        <option key={color} value={color} className="bg-black text-white">{color}</option>
                      ))}
                    </select>
                  </label>
                ) : null}

                <label className="block">
                  <span className="body-copy mb-2 block font-semibold">Anzahl</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={selection?.quantity || 1}
                    onChange={(event) => setSelectedOptions((current) => ({ ...current, [product.id]: { ...current[product.id], quantity: Math.max(1, Number(event.target.value) || 1) } }))}
                    className="body-copy min-w-0 w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 outline-none focus:border-[color:var(--color-accent)]"
                  />
                </label>
              </div>

              <Button onClick={() => handleAddToCart(product)} className="mt-6 w-full flex-wrap py-2">
                <ShoppingCart className="h-4 w-4" /> In den Warenkorb – {formatPrice(product.price * (selection?.quantity || 1))}
              </Button>
            </article>
          );
        })}
      </div>
    </div>
  );
}