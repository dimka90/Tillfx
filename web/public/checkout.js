/**
 * TillFX Embeddable Multi-Currency Checkout SDK (v1.0.0)
 * Drop 2 lines onto any website to accept Nigerian bank transfers (Switch celo:usdt),
 * Celo wallets (cNGN / USD₮ with ERC-8021 tags), and AI agent x402 payments.
 *
 * Usage:
 *   <script src="https://your-tillfx-host/checkout.js"></script>
 *   <script>
 *     TillFX.checkout({
 *       shop: 'demo-roasters',
 *       amountNgn: 1500,
 *       description: 'Single-Origin Espresso Bag',
 *       onSuccess: (order) => console.log('Paid!', order),
 *     });
 *   </script>
 */
(function (global) {
  'use strict';

  var scriptEl = document.currentScript;
  var defaultOrigin = '';
  try {
    if (scriptEl && scriptEl.src) {
      defaultOrigin = new URL(scriptEl.src, global.location.href).origin;
    } else {
      defaultOrigin = global.location.origin;
    }
  } catch (_e) {
    defaultOrigin = global.location.origin;
  }

  var activeOverlay = null;
  var activeCallbacks = null;
  var keyHandler = null;

  function closeModal(triggerCallback) {
    if (keyHandler) {
      document.removeEventListener('keydown', keyHandler);
      keyHandler = null;
    }
    if (activeOverlay && activeOverlay.parentNode) {
      activeOverlay.parentNode.removeChild(activeOverlay);
    }
    activeOverlay = null;
    var cb = activeCallbacks;
    activeCallbacks = null;
    if (triggerCallback && cb && typeof cb.onClose === 'function') {
      try {
        cb.onClose();
      } catch (_err) {
        // ignore user callback errors
      }
    }
  }

  global.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'TILLFX_CHECKOUT_CLOSE') {
      closeModal(true);
    } else if (data.type === 'TILLFX_CHECKOUT_PAID') {
      var cb = activeCallbacks;
      if (cb && typeof cb.onSuccess === 'function') {
        try {
          cb.onSuccess(data.order || data);
        } catch (_err) {
          // ignore user callback errors
        }
      }
    }
  });

  function createModal(checkoutUrl, title) {
    closeModal(false);

    var overlay = document.createElement('div');
    overlay.id = 'tillfx-checkout-overlay';
    overlay.setAttribute(
      'style',
      [
        'position:fixed',
        'inset:0',
        'z-index:2147483647',
        'background:rgba(3,32,26,0.58)',
        'backdrop-filter:blur(6px)',
        'display:flex',
        'align-items:center',
        'justify-content:center',
        'padding:16px',
        'font-family:ui-sans-serif,system-ui,-apple-system,sans-serif',
      ].join(';'),
    );

    var frameWrap = document.createElement('div');
    frameWrap.setAttribute(
      'style',
      [
        'position:relative',
        'width:100%',
        'max-width:540px',
        'height:min(760px,92vh)',
        'background:#ffffff',
        'border:1px solid #e3eae6',
        'border-radius:28px',
        'overflow:hidden',
        'box-shadow:0 24px 80px rgba(3,32,26,0.28)',
        'display:flex',
        'flex-direction:column',
      ].join(';'),
    );

    var header = document.createElement('div');
    header.setAttribute(
      'style',
      [
        'display:flex',
        'align-items:center',
        'justify-content:space-between',
        'padding:14px 18px',
        'background:#f3f6f4',
        'border-bottom:1px solid #e3eae6',
        'color:#141a18',
        'font-size:13px',
      ].join(';'),
    );

    var brand = document.createElement('div');
    brand.setAttribute('style', 'display:flex;align-items:center;gap:8px;font-weight:700');
    brand.innerHTML =
      '<span style="display:inline-grid;place-items:center;width:24px;height:24px;border-radius:7px;background:#03201a;color:#35d07f;font-weight:800;font-size:11px">TF</span>' +
      '<span>' +
      (title || 'TillFX Secure Checkout') +
      '</span>';

    var actions = document.createElement('div');
    actions.setAttribute('style', 'display:flex;align-items:center;gap:10px');

    var openTab = document.createElement('a');
    openTab.href = checkoutUrl.replace(/[?&]embed=1/, '');
    openTab.target = '_blank';
    openTab.rel = 'noreferrer';
    openTab.textContent = 'Open tab ↗';
    openTab.setAttribute(
      'style',
      'color:#12805f;text-decoration:none;font-size:12px;font-weight:600',
    );

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close TillFX Checkout');
    closeBtn.textContent = '✕';
    closeBtn.setAttribute(
      'style',
      'background:#ffffff;border:1px solid #cdd8d2;color:#5b6866;width:30px;height:30px;border-radius:999px;cursor:pointer;font-size:13px',
    );
    closeBtn.onclick = function () {
      closeModal(true);
    };

    actions.appendChild(openTab);
    actions.appendChild(closeBtn);
    header.appendChild(brand);
    header.appendChild(actions);

    var iframe = document.createElement('iframe');
    iframe.src = checkoutUrl;
    iframe.title = 'TillFX Checkout';
    iframe.setAttribute('allow', 'clipboard-write');
    iframe.setAttribute(
      'style',
      'width:100%;flex:1;border:0;background:#ffffff',
    );

    frameWrap.appendChild(header);
    frameWrap.appendChild(iframe);
    overlay.appendChild(frameWrap);

    overlay.addEventListener('click', function (ev) {
      if (ev.target === overlay) {
        closeModal(true);
      }
    });

    keyHandler = function (ev) {
      if (ev.key === 'Escape') {
        closeModal(true);
      }
    };
    document.addEventListener('keydown', keyHandler);

    document.body.appendChild(overlay);
    activeOverlay = overlay;
  }

  function checkout(options) {
    options = options || {};
    var apiBase = (options.apiBase || defaultOrigin || '').replace(/\/+$/, '');
    var shopSlug = options.shop || options.shopSlug || 'demo-roasters';
    var amountNgn = Number(options.amountNgn || options.amount || 0);
    var description = options.description || 'Checkout order';
    var reference = options.reference || undefined;

    if (!amountNgn || amountNgn <= 0) {
      var badAmountErr = new Error('TillFX.checkout requires a positive amountNgn.');
      if (typeof options.onError === 'function') options.onError(badAmountErr);
      return Promise.reject(badAmountErr);
    }

    activeCallbacks = {
      onSuccess: options.onSuccess,
      onClose: options.onClose,
      onError: options.onError,
    };

    return fetch(apiBase + '/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shopSlug: shopSlug,
        amountNgn: amountNgn,
        description: description,
        reference: reference,
      }),
    })
      .then(function (res) {
        return res.json().then(function (json) {
          if (!res.ok) {
            throw new Error(json.error || 'Could not create TillFX checkout order');
          }
          return json;
        });
      })
      .then(function (data) {
        var embedUrl =
          data.checkoutUrl + (data.checkoutUrl.indexOf('?') === -1 ? '?embed=1' : '&embed=1');
        createModal(embedUrl, (data.shop && data.shop.name) || 'TillFX Checkout');
        return data;
      })
      .catch(function (err) {
        if (typeof options.onError === 'function') {
          options.onError(err);
        }
        throw err;
      });
  }

  // Declarative zero-JS HTML buttons: <button data-tillfx-shop="demo-roasters" data-tillfx-amount="1500">
  document.addEventListener('click', function (ev) {
    var el = ev.target;
    while (el && el !== document) {
      if (el.getAttribute && el.getAttribute('data-tillfx-amount')) {
        ev.preventDefault();
        checkout({
          shop: el.getAttribute('data-tillfx-shop') || 'demo-roasters',
          amountNgn: Number(el.getAttribute('data-tillfx-amount')),
          description: el.getAttribute('data-tillfx-description') || 'Checkout order',
        });
        return;
      }
      el = el.parentNode;
    }
  });

  global.TillFX = {
    version: '1.0.0',
    checkout: checkout,
    close: function () {
      closeModal(true);
    },
  };
})(window);
