import React from 'react';
import { Statistic, StatisticProps } from 'antd';
import { ArrowRightOutlined } from '@ant-design/icons';
import CountUp from 'react-countup';
import { useNavigate } from 'react-router-dom';
import { club, kicker, scoreNum } from '../../theme/clubTheme';
import useIsMobile from '../../hooks/useIsMobile';

const formatter: StatisticProps["formatter"] = (value) => (
  <CountUp end={value as number} separator="," duration={1.2} />
);

interface AnalyticsCardFooter {
  label: string;
  /** 0–100; draws a meter when present. */
  percent?: number;
  caption?: string;
}

interface AnalyticsCardProps {
  title: string;
  value: number;
  accentColor: string;
  icon: React.ReactNode;
  /** Makes the whole card a link to the report behind the figure. */
  to?: string;
  ctaLabel?: string;
  footer?: AnalyticsCardFooter;
  /** Icon beside the figure and a one-line footer: about half the height of the default card. */
  compact?: boolean;
}

const AnalyticsCard: React.FC<AnalyticsCardProps> = ({
  title,
  value,
  accentColor,
  icon,
  to,
  ctaLabel = 'View report',
  footer,
  compact = false,
}) => {
  const isMobile = useIsMobile();
  const navigate = useNavigate();

  const go = () => to && navigate(to);

  const linkProps = {
    role: to ? 'link' : undefined,
    tabIndex: to ? 0 : undefined,
    'aria-label': to ? `${title}: ${ctaLabel}` : undefined,
    title: to ? ctaLabel : undefined,
    onClick: go,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (to && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        go();
      }
    },
  };

  const accentBar = (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        height: 3,
        background: `linear-gradient(90deg, ${accentColor} 0%, ${accentColor}00 90%)`,
      }}
    />
  );

  if (compact) {
    return (
      <div className={`club-kpi club-kpi--compact${to ? ' club-kpi--link' : ''}`} {...linkProps}>
        {accentBar}

        <div className="club-kpi__row">
          <span
            className="club-kpi__icon"
            style={{ color: accentColor, background: `${accentColor}14`, border: `1px solid ${accentColor}55` }}
          >
            {icon}
          </span>
          <div className="club-kpi__main">
            <span className="club-kpi__title">{title}</span>
            <Statistic
              value={value}
              precision={2}
              prefix={<span style={{ fontSize: 14, color: 'rgba(255,255,255,0.55)', marginRight: 4, fontWeight: 600 }}>৳</span>}
              valueStyle={{
                color: '#F5F7FA',
                fontSize: 24,
                fontWeight: 800,
                lineHeight: 1,
                letterSpacing: -0.5,
                whiteSpace: 'nowrap',
                ...scoreNum,
              }}
              formatter={formatter}
            />
          </div>
          {to && (
            <span className="club-kpi__go" aria-hidden>
              <ArrowRightOutlined />
            </span>
          )}
        </div>

        {footer && (
          <div className="club-kpi__foot">
            {footer.percent !== undefined ? (
              <>
                <div className="club-meter">
                  <div className="club-meter__fill" style={{ width: `${footer.percent}%`, background: accentColor }} />
                </div>
                <span className="club-kpi__foot-text">
                  <b>{footer.percent}%</b> {footer.label}
                </span>
              </>
            ) : (
              <span>{footer.caption ?? footer.label}</span>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`club-kpi${to ? ' club-kpi--link' : ''}`}
      {...linkProps}
      style={{
        padding: isMobile ? '16px 16px 14px 18px' : '18px 22px 16px 24px',
        minHeight: isMobile ? 96 : 122,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
      }}
    >
      {/* Top accent bar in the metric's colour */}
      {accentBar}

      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ ...kicker, color: club.goldSoft, marginBottom: 12 }}>
            {title}
          </div>
          <Statistic
            value={value}
            precision={2}
            prefix={<span style={{ fontSize: isMobile ? 13 : 16, color: 'rgba(255,255,255,0.55)', marginRight: 5, fontWeight: 600 }}>৳</span>}
            valueStyle={{
              color: '#F5F7FA',
              fontSize: isMobile ? 24 : 32,
              fontWeight: 800,
              lineHeight: 1,
              letterSpacing: -0.8,
              ...scoreNum,
            }}
            formatter={formatter}
          />
        </div>

        <div style={{
          background: `${accentColor}14`,
          border: `1px solid ${accentColor}55`,
          borderRadius: 12,
          width: isMobile ? 42 : 48,
          height: isMobile ? 42 : 48,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          fontSize: isMobile ? 19 : 22,
          color: accentColor,
        }}>
          {icon}
        </div>
      </div>

      {footer && (
        <div style={{ marginTop: 16 }}>
          {footer.percent !== undefined ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 6, color: club.textMuted }}>
                <span>{footer.label}</span>
                <span style={{ color: '#F5F7FA', fontWeight: 700, ...scoreNum }}>{footer.percent}%</span>
              </div>
              <div className="club-meter">
                <div className="club-meter__fill" style={{ width: `${footer.percent}%`, background: accentColor }} />
              </div>
            </>
          ) : (
            // Same height as the meter variant so the CTA rows line up across a row of cards.
            <div style={{ fontSize: 11.5, color: club.textMuted, lineHeight: '18px', minHeight: 30 }}>
              {footer.caption ?? footer.label}
            </div>
          )}
        </div>
      )}

      {to && (
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.07)' }}>
          <span className="club-kpi__cta">
            {ctaLabel} <ArrowRightOutlined />
          </span>
        </div>
      )}
    </div>
  );
};

export default AnalyticsCard;
