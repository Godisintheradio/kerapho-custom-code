# Label Price — Black Friday v1.0.0

Script indipendente per Squarespace 7.0: pagina prodotto e schede `.ProductList-item` del catalogo. Non modifica Data Extractor, V Card, tabella, prezzi nativi, carrello o checkout. Nessuna richiesta di rete. File: `label price/label-price.js` e `label price/label-price.css`.

## Configurazione e collegamento

Il componente parte in **simulazione** al 10%. La pubblicazione dei file su GitHub non installa il componente su Squarespace: l'iniezione dei collegamenti è un passaggio separato. Prima di attivare le note sul checkout, verificare che la promozione Squarespace applichi lo stesso sconto agli stessi prodotti e varianti, inclusi quelli già in saldo. Le esclusioni della promozione non vengono lette automaticamente: questa versione mostra la campagna su tutti i prodotti con markup supportato.

Quando GitHub Pages rende disponibili i file pubblicati, i collegamenti previsti nel footer sono:

```html
<link rel="stylesheet" href="https://godisintheradio.github.io/kerapho-custom-code/label%20price/label-price.css?v=1.0.0">
<script>
window.KeraphoBlackFridayConfig = {
  enabled: true,
  discountPercent: 10,
  campaign: 'BLACK FRIDAY',
  preview: true
};
</script>
<script defer src="https://godisintheradio.github.io/kerapho-custom-code/label%20price/label-price.js?v=1.0.0"></script>
```

Non duplicare i collegamenti. `preview: false` cambia la nota in “Con sconto automatico al checkout”, con “ulteriore” per i prodotti in saldo; non configura la promozione. `enabled: false` rimuove le aggiunte quando lo script viene rieseguito. Per spegnere la sessione corrente: `window.KeraphoBlackFriday?.destroy()`. Eliminare i collegamenti e ricaricare per rimuovere l'integrazione.

## Pagina prodotto

- Ignora le sezioni prodotto nascoste.
- Badge subito visibile anche senza selezione. EXTRA prima della scelta solo se tutte le varianti sono in saldo.
- Con selettori: prezzi dopo la selezione completa e identificazione univoca. Cambio variante seguito entro circa 1,4 secondi, con verifica fra prezzo visibile e dato variante.
- Senza selettori: usa l'unica variante tecnica. Se i dati variante mancano, legge il prezzo visibile solo quando univoco.
- `onSale === true` determina EXTRA e confronto con `salePrice`; un valore di saldo residuo non basta.
- Supporta il prezzo saldo come nodo di testo, seguito da `.original-price`, oltre a `.sale-price`.
- Non aggiunge unità mancanti: confezione o m² solo se dichiarati nel testo del prezzo. Non deduce confezioni dalla presenza di €/m².
- La riga dell'extractor `.ag-product-unit-price` resta al suo posto. Il relativo sconto al m² è **indicativo**, calcolato dal valore già arrotondato a video. Non viene mostrato quando è ancora un prezzo “da”.

## Catalogo e V Card

- Badge e prezzo promozionale sotto le informazioni V Card, quando disponibili, altrimenti dopo il prezzo nativo. Nessun badge sovrapposto alle immagini in questa versione.
- Legge `.product-price` o `.ProductList-item-price`, conservando “Da” quando presente. Rimuove solo da una copia le etichette nascoste e il prezzo originale.
- EXTRA deriva dal markup del saldo della card; non scarica varianti o pagine prodotto. Se una card riassume varianti con stati di saldo diversi, il badge riflette il saldo segnalato dalla card, non garantisce lo stesso stato per tutte le varianti. La pagina prodotto verifica la variante scelta.
- Legge il prezzo al m² già calcolato dalla V Card. La dicitura “Da circa” mantiene distinto questo minimo dal prezzo della confezione: possono riferirsi a formati diversi.
- Le schede arrivate in seguito e le righe V Card aggiunte in modo asincrono vengono rilevate automaticamente. I filtri esistenti continuano a gestire la visibilità delle schede.
- Se un prezzo è ambiguo, mostra solo la label. Non deduce importi da intervalli o formati non riconosciuti.

## Limiti e verifica

Valuta supportata: EUR, prezzi con decimali italiani o punto. Nessuna gestione automatica di date, esclusioni, regole coupon, stock o pagamento a rate. Non modifica la tabella dell'extractor. Il codice rileva aggiornamenti ogni 600 ms; `destroy()` ferma il timer e rimuove solo i blocchi aggiunti.

Il prototipo pagina prodotto è stato verificato dall'utente su prodotti con/senza selettori, con/senza m² e in saldo. La prova da console di pagina prodotto e catalogo è stata confermata funzionante dall’utente, incluse le rifiniture CSS. I test locali rappresentativi controllano anche le successive modifiche ai file; la pubblicazione e l’installazione sul sito restano operazioni separate, non eseguite.

Verifica locale: `node --check "label price/label-price.js"` e `python3 tests/black-friday.smoke.py` dalla radice del repository. Il test browser richiede Python Playwright e Chromium in `/usr/bin/chromium` (già disponibili nell'ambiente cloud). Controlla il markup saldo reale fornito dall'utente, varianti miste, prodotti senza unità, prezzi catalogo “Da”, arrivo asincrono V Card, caricamento ripetuto, disattivazione, layout mobile e assenza di richieste di rete. Confronta anche il prezzo nativo e una tabella campione prima e dopo l'esecuzione.

## Stile approvato

Entrambi i prezzi promozionali sono a **14 px, peso 600**, su desktop e mobile. Il blocco nelle card ha margine `14px 0 20px 10px`: 10 px a sinistra. Il dettaglio prodotto ha margine `18px 0 24px`. Badge nero a 10 px, peso 600; note a 10 px, peso 400. Lo stile non modifica le righe originali di prezzo o la tabella del Data Extractor.

La cartella `label price` contiene solo i due file del componente. Negli URL lo spazio va scritto `%20`. Non caricare anche le precedenti prove da console: ricaricare la pagina prima del test d’integrazione. L’override di configurazione deve precedere il file JavaScript; il CSS va caricato una sola volta.
