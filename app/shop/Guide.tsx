"use client";

import { useState } from "react";
import { money, type Listing } from "../../storefront/model";

function photo(item: Listing, index: number) {
  const media = item.media[index];
  return <img src={"/shop-preview/" + media.key} alt={media.alt} />;
}

const steps = [
  ["Center on the neck", "Seat the guide along the fretboard and engage both self-centering mechanisms. Lock the arms once the guide sits square."],
  ["Set the scale length", "Check the distance from the nut with your rule. Slide the adjustable rail to the desired scale length and lock it in place."],
  ["Check the bridge", "Use the locating screw to reference the saddle slot. Verify the string paths and saddle compensation before gluing or drilling."]
];

export function Guide({ item, detail, add }: { item: Listing; detail: boolean; add: () => void }) {
  const [active, select] = useState(0);
  const price = money(item.variants[0].cents);
  const url = "/shop/?product=" + item.slug;
  return <div className="guide">
    {detail ? <article className="guide-detail">
      <div>
        <div className="guide-main">{photo(item, active)}</div>
        <div className="guide-strip" aria-label="Product photographs">
          {item.media.map((media, i) => <button key={media.key} type="button" aria-label={"Show " + media.alt}
            aria-pressed={i === active} onClick={() => select(i)}>{photo(item, i)}</button>)}
        </div>
      </div>
      <div className="guide-info">
        <p className="eyebrow">Alignment guides · V2</p>
        <h1>{item.title}</h1>
        <p className="guide-price">{price} <small>USD</small></p>
        <p>{item.description}</p>
        <dl>
          <div><dt>Scale length</dt><dd>{item.specifications} <br/>593.7–689.0 mm</dd></div>
          <div><dt>Guitars</dt><dd>Acoustic, classical and electric</dd></div>
          <div><dt>Material</dt><dd>Carbon fiber reinforced PLA</dd></div>
          <div><dt>Color</dt><dd><span className="guide-swatch" />Black</dd></div>
        </dl>
        <button className="guide-buy" type="button" onClick={add}>Add to cart <span>{price}</span></button>
        <p className="guide-caption">Store preview · Checkout is disabled</p>
        <details><summary>What’s included</summary><p>One black V2 guide with two self-centering mechanisms, a locking scale rail and an adjustable bridge locating screw. Guitar, bridge and measuring rule shown for reference.</p></details>
        <details><summary>Will it fit my guitar?</summary><p>Check the scale length by doubling the distance from the nut to the center of the 12th fret. The guide adjusts from {item.specifications}. Check the bridge layout and clearance for the centering arms on your instrument.</p></details>
      </div>
    </article> : <section className="guide-feature">
      <div className="guide-copy">
        <p className="eyebrow">Featured tool &nbsp; / &nbsp; V2</p>
        <h1>{item.title}</h1>
        <p>Carry the neck centerline to the bridge and set your scale length in one setup.</p>
        <a className="guide-buy" href={url}>View guide <span>{price} &nbsp; →</span></a>
      </div>
      <a href={url} className="guide-cover" aria-label="View the neck centering guide">{photo(item, 0)}</a>
    </section>}
    <section className="guide-method">
      <p className="eyebrow">At the bench</p>
      <h2>How the guide works</h2>
      <div className="guide-steps">{steps.map(([title, copy], i) => <div key={title}>
        {photo(item, i+2)}<h3><span>0{i+1}</span>{title}</h3><p>{copy}</p>
      </div>)}</div>
      {!detail && <a href={url} className="text-link">See specifications and photos →</a>}
    </section>
    <footer>Designed and built in Littleton, Colorado &nbsp; · &nbsp; Usonian Guitar Co.</footer>
  </div>;
}
