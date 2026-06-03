import React, { useEffect, useRef } from 'react';
import { formatNumber, SPINNER_SVG } from '../../ui-utils';

interface ProfilePopupProps {
  colName: string;
  profileData: Record<string, unknown> | null | undefined;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  top?: number;
  left?: number;
  position?: 'absolute' | 'fixed';
  alignRight?: boolean;
}

const ProfilePopup: React.FC<ProfilePopupProps> = ({
  colName,
  profileData,
  loading,
  error,
  onClose,
  top,
  left,
  position = 'absolute',
  alignRight = false
}) => {
  const popupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (
        popupRef.current &&
        !popupRef.current.contains(target) &&
        !target.closest('.sqlnb-profile-btn')
      ) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [onClose]);

  const renderContent = () => {
    if (loading) {
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)' }}>
          <span dangerouslySetInnerHTML={{ __html: SPINNER_SVG }} />
          Loading profile...
        </div>
      );
    }

    if (error) {
      return <div style={{ color: 'var(--danger)' }}>Failed: {error}</div>;
    }

    if (!profileData) {
      return <div style={{ color: 'var(--text-muted)' }}>Profiling not available.</div>;
    }

    const totalRows = Number(profileData['_sqlnb_total_rows'] || profileData['_total_rows'] || 0);
    const nulls = Number(profileData[`${colName}__nulls`] || 0);
    const distinct = Number(profileData[`${colName}__distinct`] || 0);
    const count = Number(profileData[`${colName}__count`] || 0);
    const nullPct = totalRows > 0 ? ((nulls / totalRows) * 100).toFixed(1) + '%' : '0%';

    let type = 'string';
    const minVal = profileData[`${colName}__min`];
    const meanVal = profileData[`${colName}__mean`];
    if (meanVal !== undefined && meanVal !== null) {
      type = 'numeric';
    } else if (
      minVal !== undefined &&
      typeof minVal === 'string' &&
      minVal.match(/^\d{4}-\d{2}-\d{2}/)
    ) {
      type = 'date';
    }

    const { typeLabel, typeBg, typeColor } =
      type === 'numeric'
        ? { typeLabel: 'Numeric', typeBg: 'color-mix(in srgb, var(--border-focus) 10%, transparent)', typeColor: 'var(--border-focus)' }
        : type === 'date'
        ? { typeLabel: 'Date', typeBg: 'color-mix(in srgb, var(--success) 10%, transparent)', typeColor: 'var(--success)' }
        : { typeLabel: 'Categorical', typeBg: 'color-mix(in srgb, var(--primary) 10%, transparent)', typeColor: 'var(--primary)' };

    const fmtNum = (v: unknown) => {
      if (v === null || v === undefined || v === '') return '—';
      const n = Number(v);
      if (isNaN(n)) return '—';
      return formatNumber(Number(n.toFixed(2)));
    };

    const renderRow = (label: string, val: React.ReactNode, isDanger: boolean = false) => (
      <React.Fragment key={label}>
        <div style={{ color: 'var(--text-muted)' }}>{label}</div>
        <div style={{ textAlign: 'right', color: isDanger ? 'var(--danger)' : undefined }}>{val}</div>
      </React.Fragment>
    );

    const statsList: React.ReactNode[] = [];
    statsList.push(
      renderRow(
        'Null %',
        <span>
          {nullPct} <span style={{ color: 'var(--text-subtle)', fontSize: 'var(--text-xs)' }}>({formatNumber(nulls)})</span>
        </span>,
        nulls > 0
      )
    );
    statsList.push(renderRow('Distinct', formatNumber(distinct)));
    statsList.push(renderRow('Count', formatNumber(count)));

    if (type === 'numeric') {
      statsList.push(renderRow('Min', fmtNum(profileData[`${colName}__min`])));
      statsList.push(renderRow('Max', fmtNum(profileData[`${colName}__max`])));
      statsList.push(renderRow('Mean', fmtNum(profileData[`${colName}__mean`])));
      statsList.push(renderRow('Sum', fmtNum(profileData[`${colName}__sum`])));
      statsList.push(renderRow('25th %', fmtNum(profileData[`${colName}__p25`])));
      statsList.push(renderRow('50th %', fmtNum(profileData[`${colName}__p50`])));
      statsList.push(renderRow('75th %', fmtNum(profileData[`${colName}__p75`])));
    } else if (type === 'date') {
      const minVal = profileData[`${colName}__min`];
      const maxVal = profileData[`${colName}__max`];
      statsList.push(renderRow('Min', minVal ? String(minVal) : '—'));
      statsList.push(renderRow('Max', maxVal ? String(maxVal) : '—'));

      let rangeStr = '—';
      if (minVal && maxVal) {
        const d1 = new Date(minVal as string | number | Date);
        const d2 = new Date(maxVal as string | number | Date);
        if (!isNaN(d1.getTime()) && !isNaN(d2.getTime())) {
          const diffDays = Math.round(Math.abs(d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
          if (diffDays >= 365) rangeStr = (diffDays / 365).toFixed(1) + ' years';
          else if (diffDays >= 30) rangeStr = Math.round(diffDays / 30) + ' months';
          else rangeStr = diffDays + ' days';
        }
      }
      statsList.push(renderRow('Range', <span style={{ color: 'var(--success)', fontWeight: 500 }}>{rangeStr}</span>));
    } else {
      const topVal = profileData[`${colName}__top`];
      const topFreq = Number(profileData[`${colName}__top_freq`] || 0);
      statsList.push(renderRow('Top Value', topVal !== undefined && topVal !== null ? String(topVal) : '—'));
      if (topVal !== undefined && topVal !== null && totalRows > 0) {
        const pct = ((topFreq / totalRows) * 100).toFixed(1);
        statsList.push(
          renderRow(
            'Top Freq',
            <span>
              {formatNumber(topFreq)} <span style={{ color: 'var(--text-subtle)', fontSize: 'var(--text-xs)' }}>({pct}%)</span>
            </span>
          )
        );
      } else {
        statsList.push(renderRow('Top Freq', '—'));
      }
    }

    return (
      <>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: '8px', borderBottom: '1px solid var(--border-color)', paddingBottom: '6px' }}>
          <strong style={{ fontSize: 'var(--text-md)', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '180px' }} title={colName}>
            {colName}
          </strong>
          <span style={{ fontSize: 'var(--text-xs)', marginLeft: 'auto', padding: '2px 6px', borderRadius: 'var(--border-radius-sm)', background: typeBg, color: typeColor }}>
            {typeLabel}
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '6px 12px', fontSize: 'var(--text-sm)', marginBottom: '8px', lineHeight: 1.4 }}>
          {statsList}
        </div>
      </>
    );
  };

  return (
    <div
      ref={popupRef}
      className="sqlnb-profile-popup"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      style={{
        position,
        zIndex: 9999,
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-color)',
        boxShadow: 'var(--shadow-md)',
        borderRadius: 'var(--border-radius-sm)',
        minWidth: '280px',
        maxHeight: '350px',
        overflow: 'auto',
        top: position === 'fixed' ? `${top}px` : '100%',
        marginTop: position === 'fixed' ? '0px' : '6px',
        left: position === 'fixed' ? `${left}px` : (alignRight ? 'auto' : '0px'),
        right: position === 'fixed' ? 'auto' : (alignRight ? '0px' : 'auto'),
        display: 'block'
      }}
    >
      <div className="sqlnb-profile-content" style={{ padding: '12px', fontWeight: 'normal', color: 'var(--text-main)' }}>
        {renderContent()}
      </div>
    </div>
  );
};

export default ProfilePopup;
