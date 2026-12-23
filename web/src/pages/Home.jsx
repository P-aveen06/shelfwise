import { appName, tagline } from "../app-info.js";

export default function Home({ menu }) {
    return (
        <section>
            <div className="hero">
                <h1>{appName}</h1>
                <p>{tagline}</p>
            </div>
            {menu.length === 0 ? <p className="empty">No pages yet</p> : <p>Choose a page from the menu</p>}
            <h2>Start your shop in three steps</h2>
            <ol className="steps">
                <li><span className="step-number" aria-hidden="true">1</span><strong>Add what you sell</strong>Give every product a name, a code and a price.</li>
                <li><span className="step-number" aria-hidden="true">2</span><strong>Count what is on the shelf</strong>Then you see how much is left and what to order.</li>
                <li><span className="step-number" aria-hidden="true">3</span><strong>Ring up the first sale</strong>The app takes the pieces off the shelf for you.</li>
            </ol>
        </section>
    );
}
