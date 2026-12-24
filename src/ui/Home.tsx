export type Mode = 'explore' | 'draw' | 'predict' | 'steps'

export function Home({ onMode }: { onMode: (m: Mode) => void }) {
  const card = (mode: Mode, title: string, desc: string, action: string, ready: boolean, primary = false) => (
    <div className={`flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${ready ? '' : 'opacity-60'}`}>
      <div className="flex-1">
        <p className="font-bold text-slate-900">{title}</p>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">{desc}</p>
      </div>
      <button
        onClick={() => onMode(mode)}
        disabled={!ready}
        className={`min-h-14 shrink-0 rounded-xl px-5 font-bold shadow-sm active:translate-y-px disabled:shadow-none ${primary ? 'bg-pos text-white' : 'border-2 border-pos bg-white text-pos'} disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-500`}
      >
        {ready ? action : '準備中'}
      </button>
    </div>
  )
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      <header className="text-center">
        <h1 className="text-2xl font-bold text-slate-900">描いてわかる電磁誘導</h1>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">
          磁石や導体棒を動かすと、磁束と起電力のグラフになる。
          <br />
          起電力は <b className="text-phi">Φ-t グラフの傾き</b> にマイナスをつけたもの。手を動かして確かめよう
        </p>
      </header>
      <section className="flex flex-col gap-3">
        {card('explore', '動かして見る', '磁石とコイル、平行レールと導体棒。動かした運動と Φ-t・V-t を、同じ時刻カーソルで見比べる', '動かす', true, true)}
        {card('draw', '描いて確かめる', 'Φ-t から V-t を、V-t から Φ-t を描いて答え合わせ', '描く', false)}
        {card('predict', '予想チャレンジ', '起電力のグラフや誘導電流の向きを予想してから、動かして確かめる', '挑戦する', false)}
        {card('steps', 'ステップ学習', '磁束とは何か、から順に、起電力のグラフの読み方を身につける', 'はじめる', false)}
      </section>
      <footer className="text-center text-xs leading-relaxed text-slate-500">
        <p>V = −N dΦ/dt。Φ は1巻きあたりの磁束、正の向き n は図の矢印で示します。</p>
        <p className="mt-1">この端末の中だけで動きます。外部には何も送りません。</p>
      </footer>
    </div>
  )
}
