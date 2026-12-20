import { icon, avatar, tile } from './art.js'
import { esc, signed, eventText, grouped } from './table.js'

export function button(action, label, style = 'emerald', attrs = '') {
  return `<button class="${style}" data-do="${action}" ${attrs}>${label}</button>`
}

export const rules = `<div class="rulebook">
  <h3>开局与定缺</h3>
  <p>四人一桌，万、条、筒各 36 张。庄家 14 张，其他人 13 张。开启换三张时，每人选三张同花色的牌，统一随机向上家、对家或下家交换。</p>
  <p>各自选定一种花色为缺门。只要还有这种牌，出牌就得先打它，也不能碰、杠或胡这种花色。不能吃牌。</p>
  <h3>摸牌、碰杠和胡牌</h3>
  <p>点一张手牌选中，再点一次或按「出牌」打出。听牌时显示能胡的牌和剩余张数的上限。点「提示」可查看电脑建议。</p>
  <p>四组顺子或刻子加一对将，也可以七对。手里没有缺门才能胡。胡优先于碰杠，允许一炮多响。放过他人打出的胡牌后，在自己下次摸牌前只能接更高番的炮。补杠能被抢胡，暗杠在亮牌前仅自己可见。</p>
  <p>胡牌后亮牌退出，其他人继续。自摸由仍在场的其他玩家各付一份，点炮由放炮者支付。三家胡牌或牌墙摸完即结算。</p>
  <h3>本桌番数</h3>
  <p>平胡 0 番计 1 分，每加 1 番分数翻倍。碰碰胡 1 番，七对、金钩钓各 2 番，龙七对 3 番。清一色另加 2 番，每根加 1 番，龙七对已含一根。</p>
  <p>自摸、杠上花、杠上炮、抢杠胡、海底胡各加 1 番。可设置 3、4 或 5 番封顶。直杠由放杠者付 2 分，暗杠每家付 2 分，补杠每家付 1 分。杠后立即点炮，本次杠收入转给胡家，多家胡时按座次平分。</p>
  <h3>荒庄结算</h3>
  <p>未听牌者退还未转移的杠收入。仍有缺门的是花猪，向每个非花猪玩家赔封顶分。其余未胡未听的玩家，按每位听牌者可胡的最高基本牌型赔分，称为查大叫。</p>
  <h3>好友房</h3>
  <p>分享四位数字房间码，空座开局时自动补电脑。联机换牌 45 秒，定缺和出牌 30 秒，响应 12 秒。超时或掉线由电脑代打，所有人掉线后保留牌桌 10 分钟。积分只用于本局。</p>
</div>`

export function options(opts, editable = true) {
  if (!editable) return `<p class="center">${opts.exchange ? '换三张' : '不换牌'} · 定缺 · ${opts.cap} 番封顶</p>`
  const pill = (action, k, label, selected) =>
    button(action, label, 'pill', `data-k="${k}" aria-pressed="${selected}"`)
  return `<div class="options">
    <div><span>换三张</span><div>${pill('exchangeOpt',1,'开启',opts.exchange)}${pill('exchangeOpt',0,'关闭',!opts.exchange)}</div></div>
    <div><span>番数封顶</span><div>${[3,4,5].map(k=>pill('cap',k,k+' 番',opts.cap===k)).join('')}</div></div>
  </div>`
}

export function lobby(r) {
  const host = r.host === r.seat
  const seats = [0,1,2,3].map(i => {
    if (i >= r.names.length) return '<div class="waiting">' + icon('add') + '<small>空位</small></div>'
    const who = i === r.seat ? '我' : '牌友'
    return `<div>${avatar(i)}<b>${esc(r.names[i])}</b><small>${i===r.host ? '房主 · ':''}${who}</small></div>`
  })
  return `<div class="room-bar"><div><small>房间码</small><strong>${r.code}</strong></div>
    ${button('copy',icon('copy') + '复制邀请','subtle')}</div>
    <div class="lobby-seats">${seats.join('')}</div>${options(r.opts,host)}
    <p class="center">${host ? '开局时空位由电脑补齐。' : '等待房主开局，空位将由电脑补齐。'}</p>
    <div class="dialog-actions">${button('leave','离开房间','subtle')}${host ? button('start','开始对局','gold') : ''}</div>`
}

export function ledger(r, result) {
  const v = r.state, name = i => esc(r.names[i])
  const rows = v.players.map((p,i) => ({ ...p, i })).sort((a,b) => b.score - a.score)
  const details = v.ledger.map(x =>
    `<li><span>${name(x.from)} ${icon('next')} ${name(x.to)}</span><span>${x.reason}</span><strong>${x.points} 分</strong></li>`
  ).reverse().join('')
  const events = v.events.slice().reverse().map(e => `<li>${eventText(e,r.names)}</li>`).join('')
  return `<div class="scores">
    ${rows.map(p => {
      const w = p.won
      const text = w ? `${w.index}胡 · ${w.tags.join(' · ')} · ${w.fan}番${w.capped ? '封顶' : ''}` :
        p.check || (v.end ? '未胡牌' : '对局中')
      return `<div class="score-row ${p.i===r.seat?'you':''}">${avatar(p.i)}
        <div><b>${name(p.i)}${p.i===r.seat && r.names[p.i]!=='自己'?'（我）':''}</b><small>${text}</small></div>
        <strong class="${p.score>0?'plus':p.score<0?'minus':''}">${signed(p.score)}</strong></div>`
    }).join('')}</div>
    ${result ? `<details><summary>查看四家手牌</summary>${v.players.map((p,i)=>
      `<div class="final-hand"><b>${name(i)}</b><div>${grouped(p.melds)}${p.hand.map(t=>tile(t)).join('')}${p.won&&!p.won.self ? tile(p.won.tile,'winning'):''}</div></div>`
    ).join('')}</details>` : ''}
    <details ${result ? '' : 'open'}><summary>计分明细（${v.ledger.length}）</summary>
      <ul class="transfers">${details || '<li>暂无计分</li>'}</ul></details>
    <details><summary>出牌记录</summary><ul>${events || '<li>尚未出牌</li>'}</ul></details>
    <div class="dialog-actions">${result ?
      button('leave','返回首页','subtle') + (r.local ? button('again','再来一局','gold') :
      r.host === r.seat ? button('again','返回房间','gold') : button('close','查看牌桌')) : button('close','回到牌桌','gold')}</div>
    ${result && !r.local && r.host !== r.seat ? '<p class="center">房主返回房间后可再开一局</p>':''}`
}
