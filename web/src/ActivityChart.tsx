import { useId, useState } from 'react';
import { Activity } from 'lucide-react';
import type { DayActivity } from './order-view';

const number = new Intl.NumberFormat('ar-LY');
export default function ActivityChart({ days }: { days: DayActivity[] }) {
  const [selected, setSelected] = useState<number | null>(null);
  const gradient = useId();
  const selectedDay = selected === null ? undefined : days[selected];
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const peak = Math.max(1, ...days.map(({ count }) => count));
  const spots = days.map(({ count }, i) => [700 - (i + .5) * (700 / days.length), 120 - count / peak * 100]);
  const line = spots.map(([x,y],i) => (i ? 'L' : 'M') + x + ',' + y).join(' ');
  const area = spots.length ? line + ' L' + spots.at(-1)?.[0] + ',120 L' + spots[0][0] + ',120 Z' : '';
  return <section className="insights-panel rhythm-activity" aria-labelledby="activity-title">
    <div className="rhythm-activity-copy">
      <span className="rhythm-tag"><Activity size={16} aria-hidden="true" /> آخر 7 أيام</span>
      <h2 id="activity-title">حركة الطلبات</h2>
      <p>الطلبيات المسجّلة كل يوم. اختر يوم باش تشوف عدده.</p>
      <div className="rhythm-activity-value" aria-live="polite">
        <strong>{number.format(selectedDay?.count ?? total)}</strong><span>{selectedDay ? selectedDay.label + ' · طلبية' : 'طلبية خلال الأسبوع'}</span>
      </div>
      {selectedDay && <button type="button" className="btn ghost rhythm-reset" onClick={() => setSelected(null)}>رجوع لإجمالي الأسبوع</button>}
    </div>
    <div className="rhythm-chart" aria-label="اختيار يوم من نشاط الطلبات" role="group">
      <div className="rhythm-plot">
        <svg viewBox="0 0 700 120" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox">
            <stop stopColor="#ad7655" stopOpacity=".30" /><stop offset="1" stopColor="#ad7655" stopOpacity=".04" />
          </linearGradient></defs>
          {[20,70,120].map(y => <path key={y} d={`M0,${y} H700`} className="rhythm-gridline" />)}
          <path d={area} fill={`url(#${gradient})`} />
          <path d={line} className="rhythm-trendline" />
          {spots.map(([x,y],i) => <circle key={i} cx={x} cy={y} r={selected === i ? 6 : 3.7} className={selected === i ? 'is-chosen' : undefined} vectorEffect="non-scaling-stroke" />)}
        </svg>
        <div className="rhythm-chart-cells" style={{gridTemplateColumns:`repeat(${days.length || 1},minmax(0,1fr))`}}>
          {days.map((day, i) => <button type="button" key={i} aria-label={`${day.label}: ${day.count} طلبية`} aria-pressed={selected === i}
            onClick={() => setSelected(selected === i ? null : i)}><span>{day.label}</span><b>{number.format(day.count)}</b></button>)}
        </div>
      </div>
    </div>
  </section>;
}
