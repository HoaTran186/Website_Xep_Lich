import React, { useState } from 'react';
import { Lock, LogIn, CalendarDays } from 'lucide-react';
import { loginAdmin } from '../api/client.js';

export default function AdminLoginPage({ onSuccess, onGoToLeavePortal }) {
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!password) {
      setError('Vui lòng nhập mật khẩu quản trị.');
      return;
    }
    setSubmitting(true);
    try {
      await loginAdmin(password);
      setPassword('');
      onSuccess();
    } catch (err) {
      setError(err.message || 'Mật khẩu không đúng.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="portal-shell">
      <div className="portal-card portal-card-login">
        <div className="portal-banner-wrap">
          <img
            src="/logo-banner.png"
            alt="Trung tâm Đào tạo & Sát hạch Lái xe Sông Tiền"
            className="portal-banner-img"
          />
        </div>
        <div className="portal-header portal-header-centered">
          <div className="portal-title-pill">
            <Lock size={14} />
            <span>KHU VỰC QUẢN TRỊ VIÊN (ADMIN)</span>
          </div>
          <p>Đăng nhập mật khẩu quản trị để xem và sắp xếp lịch trực tuần</p>
        </div>

        <form className="portal-form" onSubmit={handleSubmit}>
          {error && <div className="form-error">{error}</div>}

          <label className="field">
            <span>Mật khẩu quản trị *</span>
            <input
              type="password"
              autoFocus
              required
              placeholder="Nhập mật khẩu Admin..."
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          <button type="submit" className="btn btn-primary portal-submit-btn" disabled={submitting}>
            <LogIn size={16} />
            {submitting ? 'Đang kiểm tra...' : 'Đăng nhập Quản trị'}
          </button>
        </form>

        <div className="portal-history" style={{ textAlign: 'center' }}>
          <p className="empty-hint" style={{ marginBottom: 8 }}>
            Bạn là nhân viên muốn gửi đơn xin nghỉ?
          </p>
          <button type="button" className="btn btn-outline btn-sm" onClick={onGoToLeavePortal}>
            <CalendarDays size={14} /> Mở trang Đăng ký xin nghỉ
          </button>
        </div>
      </div>
    </div>
  );
}
