/**
 * XTREME GYM MANAGEMENT SYSTEM - FRONT-DESK CLIENT CONTROLLER
 * Zero external libraries, ultra-responsive, front-desk optimized.
 */

class GymApp {
  constructor() {
    this.currentTab = 'checkin';
    this.currentMemberFilter = 'all';
    this.currentClassDayFilter = '';
    this.searchDebounceTimer = null;
    this.selectedMember = null;
    this.activeMemberDetailId = null;
    this.audioCtx = null;
  }

  // --- INITIALIZATION ---
  init() {
    this.initClock();
    this.initKeyboardShortcuts();
    this.initSearchInput();
    this.loadDashboardStats();
    this.loadTodayAttendance();
    this.loadClasses();
    this.loadMembers();
    this.loadRenewalsAlerts();

    // Auto-refresh stats and attendance every 60 seconds
    setInterval(() => {
      this.loadDashboardStats();
      if (this.currentTab === 'checkin') {
        this.loadTodayAttendance();
      }
    }, 60000);
  }

  // Web Audio synthetic chimes (No sound files needed)
  playAudioFeedback(type = 'success') {
    try {
      if (!this.audioCtx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        this.audioCtx = new AudioContext();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }

      const now = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      if (type === 'success') {
        // High 2-tone pleasant ping (D5 -> A5)
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.setValueAtTime(880.00, now + 0.08);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
      } else if (type === 'warning') {
        // Double low beep
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(220, now);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
        osc.start(now);
        osc.stop(now + 0.25);
      }
    } catch (e) {
      // Audio not supported or blocked, ignore gracefully
    }
  }

  initClock() {
    const timeEl = document.getElementById('liveTime');
    const dateEl = document.getElementById('liveDate');

    const updateTime = () => {
      const now = new Date();
      timeEl.textContent = now.toLocaleTimeString('en-US', { hour12: false });
      dateEl.textContent = now.toLocaleDateString('en-US', { 
        weekday: 'short', 
        month: 'short', 
        day: 'numeric', 
        year: 'numeric' 
      });
    };
    updateTime();
    setInterval(updateTime, 1000);
  }

  initKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      // '/' focuses search bar from anywhere
      if (e.key === '/' && document.activeElement.tagName !== 'INPUT') {
        e.preventDefault();
        this.switchTab('checkin');
        const searchInput = document.getElementById('checkinSearchInput');
        if (searchInput) searchInput.focus();
      }
      // 'Escape' closes open modals
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden'));
      }
    });
  }

  // Switch Main Navigation Tabs
  switchTab(tabName) {
    this.currentTab = tabName;
    document.querySelectorAll('.nav-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });

    document.querySelectorAll('.view-panel').forEach(panel => {
      panel.classList.remove('active');
    });

    const target = {
      'checkin': 'viewCheckin',
      'members': 'viewMembers',
      'classes': 'viewClasses',
      'renewals': 'viewRenewals'
    }[tabName];

    if (target) {
      document.getElementById(target).classList.add('active');
    }

    if (tabName === 'checkin') {
      const searchInput = document.getElementById('checkinSearchInput');
      if (searchInput) searchInput.focus();
    } else if (tabName === 'members') {
      this.loadMembers();
    } else if (tabName === 'classes') {
      this.loadClasses();
    } else if (tabName === 'renewals') {
      this.loadRenewalsAlerts();
    }
  }

  // --- DASHBOARD STATS ---
  async loadDashboardStats() {
    try {
      const res = await fetch('/api/stats/dashboard');
      if (!res.ok) return;
      const data = await res.json();

      document.getElementById('countTodayCheckins').textContent = data.today_checkins;
      document.getElementById('countActiveMembers').textContent = data.active_members;
      document.getElementById('countExpiringSoon').textContent = data.expiring_soon_count;
      document.getElementById('alertExpiringCount').textContent = data.expiring_soon_count;
      document.getElementById('alertExpiredCount').textContent = data.expired_members;

      // Populate today's classes dropdown in check-in station
      const classSelect = document.getElementById('checkinClassSelect');
      if (classSelect) {
        const currentVal = classSelect.value;
        classSelect.innerHTML = '<option value="">General Gym Access (No Class)</option>';
        (data.today_classes || []).forEach(c => {
          const opt = document.createElement('option');
          opt.value = c.id;
          opt.textContent = `${c.start_time} - ${c.name} (${c.instructor}, ${c.room || 'Studio'})`;
          classSelect.appendChild(opt);
        });
        classSelect.value = currentVal;
      }
    } catch (err) {
      console.error('Failed to load stats:', err);
    }
  }

  // --- 1. FAST CHECK-IN STATION ---
  initSearchInput() {
    const input = document.getElementById('checkinSearchInput');
    if (!input) return;

    input.addEventListener('input', (e) => {
      clearTimeout(this.searchDebounceTimer);
      const q = e.target.value.trim();
      if (!q) {
        this.clearCheckinSearch();
        return;
      }
      this.searchDebounceTimer = setTimeout(() => this.performCheckinSearch(q), 120);
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        // If an action card is active, execute check-in
        if (this.selectedMember) {
          this.executeCheckin(this.selectedMember.id, false);
        } else {
          // If search results exist, check in the first one
          const firstCard = document.querySelector('.member-search-card');
          if (firstCard && firstCard.dataset.memberId) {
            const memberId = Number(firstCard.dataset.memberId);
            this.executeCheckin(memberId, false);
          }
        }
      }
    });
  }

  async performCheckinSearch(query) {
    try {
      const res = await fetch(`/api/members/search?q=${encodeURIComponent(query)}`);
      const results = await res.json();
      this.renderCheckinResults(results);
    } catch (err) {
      console.error('Search error:', err);
    }
  }

  renderCheckinResults(members) {
    const container = document.getElementById('checkinResultsContainer');
    if (!members || members.length === 0) {
      container.innerHTML = `
        <div class="search-empty-state">
          <div class="empty-icon">🔍</div>
          <p>No member found. Check spelling or <a href="#" onclick="app.openNewMemberModal(); return false;" style="color:var(--primary); font-weight:600;">register new member</a>.</p>
        </div>
      `;
      this.hideActionCard();
      return;
    }

    // Render list
    container.innerHTML = members.map(m => {
      const sub = m.subscription;
      let badgeClass = 'badge-muted';
      if (sub.status === 'active') badgeClass = 'badge-success';
      else if (sub.status === 'expiring_soon') badgeClass = 'badge-warning';
      else if (sub.status === 'expired') badgeClass = 'badge-danger';
      else if (sub.status === 'unpaid') badgeClass = 'badge-orange';

      let planText = sub.plan_name ? `${sub.plan_name} • ` : 'No Plan';
      if (sub.status === 'active') planText += `${sub.days_left}d left`;
      else if (sub.status === 'expiring_soon') planText += `Expiring in ${sub.days_left}d`;
      else if (sub.status === 'expired') planText += `Expired ${sub.days_expired}d ago`;
      else if (sub.status === 'unpaid') planText += `Unpaid ($${sub.price || 0})`;

      return `
        <div class="member-search-card" data-member-id="${m.id}" onclick="app.selectMemberForCheckin(${m.id})">
          <div class="member-info-col">
            <span class="member-card-name">${this.escapeHtml(m.full_name)}</span>
            <span class="member-card-sub">
              <span>📞 ${this.escapeHtml(m.phone)}</span>
              <span>• ${planText}</span>
            </span>
          </div>
          <span class="badge ${badgeClass}">${sub.badge}</span>
        </div>
      `;
    }).join('');

    // If exact single match or user has typed a phone number, select it right away
    if (members.length === 1) {
      this.selectMemberForCheckin(members[0].id);
    }
  }

  async selectMemberForCheckin(memberId) {
    try {
      const res = await fetch(`/api/members/${memberId}`);
      if (!res.ok) return;
      const member = await res.json();
      this.selectedMember = member;

      // Highlight card in list
      document.querySelectorAll('.member-search-card').forEach(c => {
        c.classList.toggle('selected', Number(c.dataset.memberId) === memberId);
      });

      this.renderActionCard(member);
    } catch (err) {
      console.error('Failed to select member:', err);
    }
  }

  renderActionCard(member) {
    const card = document.getElementById('checkinActionCard');
    const sub = member.current_subscription;

    let bannerClass = 'banner-none';
    let bannerHtml = '';
    let buttonsHtml = '';

    if (sub.status === 'active') {
      bannerClass = 'banner-active';
      bannerHtml = `
        <span>🟢 <strong>Active:</strong> ${this.escapeHtml(sub.plan_name)}</span>
        <span>Valid until ${sub.end_date} (${sub.days_left} days remaining)</span>
      `;
      buttonsHtml = `
        <button class="btn-hero-checkin" onclick="app.executeCheckin(${member.id}, false)">
          ✓ CHECK IN NOW (Press Enter)
        </button>
      `;
    } else if (sub.status === 'expiring_soon') {
      bannerClass = 'banner-expiring';
      bannerHtml = `
        <span>⚠️ <strong>Expiring Soon:</strong> ${this.escapeHtml(sub.plan_name)}</span>
        <span>Expires on ${sub.end_date} (Only ${sub.days_left} days left)</span>
      `;
      buttonsHtml = `
        <button class="btn-hero-checkin" onclick="app.executeCheckin(${member.id}, false)">
          ✓ CHECK IN NOW (Press Enter)
        </button>
        <button class="btn btn-primary" onclick="app.openRenewModal(${member.id}, '${this.escapeHtml(member.full_name)}')">
          Renew Plan
        </button>
      `;
    } else if (sub.status === 'expired') {
      bannerClass = 'banner-expired';
      bannerHtml = `
        <span>🔴 <strong>EXPIRED:</strong> ${this.escapeHtml(sub.plan_name)}</span>
        <span>Lapsed ${sub.days_expired} day(s) ago (${sub.end_date})</span>
      `;
      buttonsHtml = `
        <button class="btn-hero-override" onclick="app.executeCheckin(${member.id}, true)">
          ⚠️ Allow 1-Day Override Check-In
        </button>
        <button class="btn btn-primary" onclick="app.openRenewModal(${member.id}, '${this.escapeHtml(member.full_name)}')">
          Renew Membership Now
        </button>
      `;
    } else if (sub.status === 'unpaid') {
      bannerClass = 'banner-unpaid';
      bannerHtml = `
        <span>🟠 <strong>PAYMENT PENDING:</strong> ${this.escapeHtml(sub.plan_name)}</span>
        <span>Amount due: $${sub.price || 0}</span>
      `;
      buttonsHtml = `
        <button class="btn-hero-override" onclick="app.executeCheckin(${member.id}, true)">
          Allow Override Check-In
        </button>
        <button class="btn btn-primary" onclick="app.markSubPaid(${sub.sub_id}, ${member.id})">
          Mark Paid & Check-In
        </button>
      `;
    } else {
      bannerClass = 'banner-none';
      bannerHtml = `
        <span>⚪ <strong>No Active Membership Plan</strong></span>
        <span>Member has no registered subscription</span>
      `;
      buttonsHtml = `
        <button class="btn-hero-override" onclick="app.executeCheckin(${member.id}, true)">
          Allow Guest / Day Pass Check-In
        </button>
        <button class="btn btn-primary" onclick="app.openRenewModal(${member.id}, '${this.escapeHtml(member.full_name)}')">
          Assign Plan
        </button>
      `;
    }

    card.innerHTML = `
      <div class="action-card-header">
        <div>
          <div class="action-member-title">${this.escapeHtml(member.full_name)}</div>
          <div class="text-secondary" style="font-size:13px; margin-top:2px;">
            📞 ${this.escapeHtml(member.phone)} ${member.email ? `• ✉️ ${this.escapeHtml(member.email)}` : ''}
            ${member.notes ? `• <em>"${this.escapeHtml(member.notes)}"</em>` : ''}
          </div>
        </div>
        <button class="btn btn-sm btn-outline" onclick="app.openMemberDetailModal(${member.id})">
          View Profile
        </button>
      </div>

      <div class="action-status-banner ${bannerClass}">
        ${bannerHtml}
      </div>

      <div class="action-buttons-group">
        ${buttonsHtml}
      </div>
    `;

    card.classList.remove('hidden');
  }

  hideActionCard() {
    this.selectedMember = null;
    const card = document.getElementById('checkinActionCard');
    if (card) card.classList.add('hidden');
  }

  clearCheckinSearch() {
    const input = document.getElementById('checkinSearchInput');
    if (input) {
      input.value = '';
      input.focus();
    }
    const container = document.getElementById('checkinResultsContainer');
    if (container) {
      container.innerHTML = `
        <div class="search-empty-state">
          <div class="empty-icon">👈</div>
          <p>Start typing a member's name or phone number to check them in.</p>
        </div>
      `;
    }
    this.hideActionCard();
  }

  // Execute Check-in API Call
  async executeCheckin(memberId, override = false) {
    const classSelect = document.getElementById('checkinClassSelect');
    const classId = classSelect && classSelect.value ? classSelect.value : null;

    try {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          member_id: memberId,
          class_id: classId,
          override: override
        })
      });

      const data = await res.json();

      if (res.status === 422) {
        // Blocked - requires override
        this.playAudioFeedback('warning');
        this.showToast(data.message, 'warning');
        // Re-render action card so receptionist can click override
        this.selectMemberForCheckin(memberId);
        return;
      }

      if (!res.ok) {
        this.showToast(data.error || 'Check-in failed', 'danger');
        return;
      }

      // Success
      this.playAudioFeedback('success');
      let msg = data.message;
      if (data.already_checked_in_today) {
        msg += ` (Note: Already checked in earlier at ${data.previous_checkin_time.split(' ')[1]})`;
      }
      this.showToast(msg, 'success');

      // Reset search for next member
      this.clearCheckinSearch();
      this.loadTodayAttendance();
      this.loadDashboardStats();

    } catch (err) {
      console.error('Check-in error:', err);
      this.showToast('Network error during check-in', 'danger');
    }
  }

  // Load Today's Attendance Feed
  async loadTodayAttendance() {
    try {
      const res = await fetch('/api/attendance/today');
      if (!res.ok) return;
      const list = await res.json();

      const container = document.getElementById('todayAttendanceList');
      const badge = document.getElementById('feedCountBadge');
      if (badge) badge.textContent = list.length;

      if (!list || list.length === 0) {
        container.innerHTML = `
          <div class="search-empty-state">
            <div class="empty-icon">☕</div>
            <p>No check-ins recorded yet today.</p>
          </div>
        `;
        return;
      }

      container.innerHTML = list.map(item => {
        const timePart = item.check_in_time.split(' ')[1] || item.check_in_time;
        const initials = item.full_name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

        let statusTag = '';
        if (item.status_at_checkin === 'expired_override') {
          statusTag = '<span class="badge badge-danger">Expired Override</span>';
        } else if (item.status_at_checkin === 'unpaid_override') {
          statusTag = '<span class="badge badge-orange">Unpaid Override</span>';
        } else if (item.status_at_checkin === 'no_plan_override') {
          statusTag = '<span class="badge badge-muted">Guest / Day Pass</span>';
        }

        const classTag = item.class_name ? `• 🏋️ ${this.escapeHtml(item.class_name)}` : '';

        return `
          <div class="feed-item">
            <div class="feed-item-left">
              <div class="feed-avatar">${initials}</div>
              <div>
                <div class="feed-name">${this.escapeHtml(item.full_name)}</div>
                <div class="feed-details">
                  <span>📞 ${this.escapeHtml(item.phone)}</span>
                  ${classTag}
                  ${statusTag}
                </div>
              </div>
            </div>
            <div class="feed-item-right">
              <span class="feed-time">${timePart}</span>
              <button class="btn-undo" onclick="app.undoAttendance(${item.id})">Undo</button>
            </div>
          </div>
        `;
      }).join('');
    } catch (err) {
      console.error('Failed to load attendance:', err);
    }
  }

  // Undo Check-in
  async undoAttendance(attId) {
    if (!confirm('Are you sure you want to undo this check-in?')) return;
    try {
      const res = await fetch(`/api/attendance/${attId}`, { method: 'DELETE' });
      if (res.ok) {
        this.showToast('Check-in reversed', 'success');
        this.loadTodayAttendance();
        this.loadDashboardStats();
      }
    } catch (err) {
      this.showToast('Failed to undo check-in', 'danger');
    }
  }

  // --- 2. MEMBERS DIRECTORY ---
  setMemberFilter(filter) {
    this.currentMemberFilter = filter;
    document.querySelectorAll('#memberFilterPills .pill').forEach(p => {
      p.classList.toggle('active', p.dataset.filter === filter);
    });
    this.loadMembers();
  }

  async loadMembers() {
    const searchInput = document.getElementById('membersSearchInput');
    const q = searchInput ? searchInput.value.trim() : '';

    try {
      const res = await fetch(`/api/members?filter=${this.currentMemberFilter}&search=${encodeURIComponent(q)}`);
      if (!res.ok) return;
      const members = await res.json();

      const tbody = document.getElementById('membersTableBody');
      if (!members || members.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="text-muted text-center" style="padding:24px;">No members found matching filter.</td></tr>`;
        return;
      }

      tbody.innerHTML = members.map(m => {
        const sub = m.subscription;
        let badgeClass = 'badge-muted';
        if (sub.status === 'active') badgeClass = 'badge-success';
        else if (sub.status === 'expiring_soon') badgeClass = 'badge-warning';
        else if (sub.status === 'expired') badgeClass = 'badge-danger';
        else if (sub.status === 'unpaid') badgeClass = 'badge-orange';

        let expiryDisplay = sub.end_date || '-';
        if (sub.status === 'active') expiryDisplay += ` (${sub.days_left}d left)`;
        else if (sub.status === 'expiring_soon') expiryDisplay += ` (${sub.days_left}d left)`;
        else if (sub.status === 'expired') expiryDisplay += ` (${sub.days_expired}d ago)`;

        return `
          <tr>
            <td><strong>${this.escapeHtml(m.full_name)}</strong></td>
            <td>${this.escapeHtml(m.phone)}</td>
            <td>${sub.plan_name ? this.escapeHtml(sub.plan_name) : '<span class="text-muted">None</span>'}</td>
            <td>${expiryDisplay}</td>
            <td>${sub.payment_status === 'paid' ? '🟢 Paid' : (sub.payment_status === 'unpaid' ? '🔴 Unpaid' : '-')}</td>
            <td><span class="badge ${badgeClass}">${sub.badge}</span></td>
            <td class="text-right">
              <button class="btn btn-sm btn-outline" onclick="app.openMemberDetailModal(${m.id})">Profile</button>
              <button class="btn btn-sm btn-primary" onclick="app.openRenewModal(${m.id}, '${this.escapeHtml(m.full_name)}')">Renew</button>
              <button class="btn btn-sm btn-outline" onclick="app.quickCheckinFromTable(${m.id})">Check In</button>
            </td>
          </tr>
        `;
      }).join('');
    } catch (err) {
      console.error('Failed to load members:', err);
    }
  }

  quickCheckinFromTable(memberId) {
    this.switchTab('checkin');
    this.selectMemberForCheckin(memberId);
  }

  // --- MEMBER PROFILE DRAWER / MODAL ---
  async openMemberDetailModal(memberId) {
    try {
      const res = await fetch(`/api/members/${memberId}`);
      if (!res.ok) return;
      const member = await res.json();
      this.activeMemberDetailId = memberId;

      document.getElementById('detailMemberName').textContent = member.full_name;
      document.getElementById('detailMemberPhone').textContent = member.phone;
      document.getElementById('detailMemberEmail').textContent = member.email || 'None';
      document.getElementById('detailMemberEmergency').textContent = member.emergency_contact || 'None';
      document.getElementById('detailMemberNotes').textContent = member.notes || 'None';

      const statusBadge = document.getElementById('detailMemberStatusBadge');
      const sub = member.current_subscription;
      let badgeClass = 'badge-muted';
      if (sub.status === 'active') badgeClass = 'badge-success';
      else if (sub.status === 'expiring_soon') badgeClass = 'badge-warning';
      else if (sub.status === 'expired') badgeClass = 'badge-danger';
      else if (sub.status === 'unpaid') badgeClass = 'badge-orange';
      statusBadge.className = `badge ${badgeClass}`;
      statusBadge.textContent = sub.badge;

      // Render Subscriptions History Table
      const subsTbody = document.getElementById('detailSubsTableBody');
      if (!member.subscriptions || member.subscriptions.length === 0) {
        subsTbody.innerHTML = `<tr><td colspan="6" class="text-muted">No subscriptions on record.</td></tr>`;
      } else {
        subsTbody.innerHTML = member.subscriptions.map(s => {
          const isPaid = s.payment_status === 'paid';
          return `
            <tr>
              <td><strong>${this.escapeHtml(s.plan_name)}</strong></td>
              <td>${s.start_date}</td>
              <td>${s.end_date}</td>
              <td>$${s.price.toFixed(2)}</td>
              <td>${isPaid ? '🟢 Paid' : '🔴 Unpaid'}</td>
              <td>
                ${!isPaid ? `<button class="btn btn-sm btn-outline" onclick="app.markSubPaid(${s.id}, ${member.id})">Mark Paid</button>` : ''}
                <button class="btn-undo" onclick="app.deleteSubscription(${s.id}, ${member.id})">Delete</button>
              </td>
            </tr>
          `;
        }).join('');
      }

      // Render Attendance History Table
      const attTbody = document.getElementById('detailAttendanceTableBody');
      if (!member.attendance || member.attendance.length === 0) {
        attTbody.innerHTML = `<tr><td colspan="4" class="text-muted">No attendance history logged.</td></tr>`;
      } else {
        attTbody.innerHTML = member.attendance.map(a => {
          return `
            <tr>
              <td>${a.check_in_time}</td>
              <td>${a.class_name ? `🏋️ ${this.escapeHtml(a.class_name)}` : 'General Gym'}</td>
              <td><span class="badge ${a.status_at_checkin === 'valid' ? 'badge-success' : 'badge-danger'}">${a.status_at_checkin}</span></td>
              <td>${this.escapeHtml(a.notes || '-')}</td>
            </tr>
          `;
        }).join('');
      }

      this.openModal('modalMemberDetail');
    } catch (err) {
      console.error('Error opening member details:', err);
    }
  }

  openRenewModalForCurrent() {
    if (!this.activeMemberDetailId) return;
    const name = document.getElementById('detailMemberName').textContent;
    this.closeModal('modalMemberDetail');
    this.openRenewModal(this.activeMemberDetailId, name);
  }

  async markSubPaid(subId, memberId) {
    try {
      const res = await fetch(`/api/subscriptions/${subId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_status: 'paid' })
      });
      if (res.ok) {
        this.showToast('Subscription marked as Paid', 'success');
        this.loadDashboardStats();
        if (this.currentTab === 'members') this.loadMembers();
        if (this.selectedMember && this.selectedMember.id === memberId) {
          this.selectMemberForCheckin(memberId);
        }
        if (this.activeMemberDetailId === memberId) {
          this.openMemberDetailModal(memberId);
        }
      }
    } catch (err) {
      this.showToast('Failed to update subscription', 'danger');
    }
  }

  async deleteSubscription(subId, memberId) {
    if (!confirm('Are you sure you want to delete this subscription record?')) return;
    try {
      const res = await fetch(`/api/subscriptions/${subId}`, { method: 'DELETE' });
      if (res.ok) {
        this.showToast('Subscription removed', 'success');
        this.openMemberDetailModal(memberId);
        this.loadDashboardStats();
      }
    } catch (err) {
      this.showToast('Failed to delete subscription', 'danger');
    }
  }

  async deleteCurrentMember() {
    if (!this.activeMemberDetailId) return;
    if (!confirm('Are you sure you want to completely delete this member and all their records?')) return;

    try {
      const res = await fetch(`/api/members/${this.activeMemberDetailId}`, { method: 'DELETE' });
      if (res.ok) {
        this.showToast('Member deleted successfully', 'success');
        this.closeModal('modalMemberDetail');
        this.loadMembers();
        this.loadDashboardStats();
      }
    } catch (err) {
      this.showToast('Failed to delete member', 'danger');
    }
  }

  // --- 3. REGISTRATION / NEW MEMBER ---
  openNewMemberModal() {
    const form = document.getElementById('newMemberForm');
    if (form) form.reset();
    this.openModal('modalNewMember');
  }

  handleNewMemberPlanChange() {
    const select = document.getElementById('newMemberPlanSelect');
    const val = select.value;
    const durationInput = document.getElementById('newMemberDuration');
    const priceInput = document.getElementById('newMemberPrice');

    if (val === 'Monthly All-Access') {
      durationInput.value = 1;
      priceInput.value = '65.00';
    } else if (val === '3-Month Pass') {
      durationInput.value = 3;
      priceInput.value = '175.00';
    } else if (val === 'Annual Premium Pass') {
      durationInput.value = 12;
      priceInput.value = '600.00';
    } else if (val === '10-Session Punchcard') {
      durationInput.value = 3;
      priceInput.value = '90.00';
    }
  }

  async handleNewMemberSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const formData = new FormData(form);

    const payload = {
      full_name: formData.get('full_name'),
      phone: formData.get('phone'),
      email: formData.get('email'),
      emergency_contact: formData.get('emergency_contact'),
      notes: formData.get('notes'),
    };

    const planName = formData.get('plan_name');
    if (planName) {
      payload.initial_plan = {
        plan_name: planName,
        duration_months: Number(formData.get('duration_months') || 1),
        price: Number(formData.get('price') || 0),
        payment_status: formData.get('payment_status') || 'paid'
      };
    }

    try {
      const res = await fetch('/api/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (!res.ok) {
        this.showToast(data.error || 'Failed to create member', 'danger');
        return;
      }

      this.showToast('Member registered successfully!', 'success');
      this.closeModal('modalNewMember');
      this.loadDashboardStats();
      this.loadMembers();

      // Immediately select newly registered member in check-in station!
      this.switchTab('checkin');
      this.selectMemberForCheckin(data.id);

    } catch (err) {
      this.showToast('Network error during registration', 'danger');
    }
  }

  // --- 4. RENEW SUBSCRIPTIONS ---
  openRenewModal(memberId, memberName) {
    document.getElementById('renewMemberId').value = memberId;
    document.getElementById('renewMemberBanner').innerHTML = `Renewing for: <strong>${this.escapeHtml(memberName)}</strong>`;

    // Set default start date to today
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('renewStartDate').value = today;

    // Apply default 1-month preset
    this.applyRenewPreset('1month');
    this.openModal('modalRenewSubscription');
  }

  applyRenewPreset(type) {
    const startInput = document.getElementById('renewStartDate');
    const endInput = document.getElementById('renewEndDate');
    const planInput = document.getElementById('renewPlanName');
    const priceInput = document.getElementById('renewPrice');

    const startDateStr = startInput.value || new Date().toISOString().split('T')[0];
    const d = new Date(startDateStr + 'T00:00:00');

    if (type === '1month') {
      d.setMonth(d.getMonth() + 1);
      planInput.value = 'Monthly All-Access';
      priceInput.value = '65.00';
    } else if (type === '3months') {
      d.setMonth(d.getMonth() + 3);
      planInput.value = '3-Month Pass';
      priceInput.value = '175.00';
    } else if (type === '1year') {
      d.setFullYear(d.getFullYear() + 1);
      planInput.value = 'Annual Premium Pass';
      priceInput.value = '600.00';
    }

    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    endInput.value = `${year}-${month}-${day}`;
  }

  async handleRenewSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const formData = new FormData(form);
    const memberId = formData.get('member_id');

    const payload = {
      plan_name: formData.get('plan_name'),
      start_date: formData.get('start_date'),
      end_date: formData.get('end_date'),
      price: Number(formData.get('price') || 0),
      payment_status: formData.get('payment_status'),
      notes: formData.get('notes')
    };

    try {
      const res = await fetch(`/api/members/${memberId}/subscriptions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (!res.ok) {
        this.showToast(data.error || 'Failed to renew subscription', 'danger');
        return;
      }

      this.showToast('Subscription renewed successfully!', 'success');
      this.closeModal('modalRenewSubscription');
      this.loadDashboardStats();
      this.loadMembers();
      this.loadRenewalsAlerts();

      if (this.selectedMember && this.selectedMember.id === Number(memberId)) {
        this.selectMemberForCheckin(Number(memberId));
      }

    } catch (err) {
      this.showToast('Failed to submit renewal', 'danger');
    }
  }

  // --- 5. CLASS TIMETABLE ---
  setClassDayFilter(day) {
    this.currentClassDayFilter = day;
    document.querySelectorAll('#dayFilterPills .pill').forEach(p => {
      p.classList.toggle('active', p.dataset.day === day);
    });
    this.loadClasses();
  }

  async loadClasses() {
    try {
      let url = '/api/classes';
      if (this.currentClassDayFilter) {
        url += `?day=${encodeURIComponent(this.currentClassDayFilter)}`;
      }

      const res = await fetch(url);
      if (!res.ok) return;
      const classes = await res.json();

      const container = document.getElementById('classesGrid');
      if (!classes || classes.length === 0) {
        container.innerHTML = `
          <div class="search-empty-state" style="grid-column: 1 / -1;">
            <div class="empty-icon">📅</div>
            <p>No classes scheduled for this day. Click "+ Add Class" to create one.</p>
          </div>
        `;
        return;
      }

      const todayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });

      container.innerHTML = classes.map(c => {
        const isToday = c.day_of_week === todayName;
        return `
          <div class="class-card ${isToday ? 'today-class' : ''}">
            <div class="class-card-top">
              <div>
                <span class="badge ${isToday ? 'badge-success' : 'badge-muted'}">${c.day_of_week} ${isToday ? '(Today)' : ''}</span>
                <div class="class-name" style="margin-top:6px;">${this.escapeHtml(c.name)}</div>
                <div class="class-time">${c.start_time} - ${c.end_time}</div>
              </div>
            </div>

            <div>
              <div class="class-instructor">👤 Instructor: <strong>${this.escapeHtml(c.instructor)}</strong></div>
              <div class="class-meta" style="margin-top:8px;">
                <span>📍 ${this.escapeHtml(c.room || 'General Studio')}</span>
                <span>Max: ${c.capacity} members</span>
              </div>
            </div>

            <div class="class-actions">
              <button class="btn btn-sm btn-outline" onclick="app.openEditClassModal(${JSON.stringify(c).replace(/"/g, '&quot;')})">Edit</button>
              <button class="btn-undo" onclick="app.deleteClass(${c.id})">Delete</button>
            </div>
          </div>
        `;
      }).join('');
    } catch (err) {
      console.error('Failed to load classes:', err);
    }
  }

  openNewClassModal() {
    const form = document.getElementById('classForm');
    form.reset();
    document.getElementById('classEditId').value = '';
    document.getElementById('modalClassTitle').textContent = 'Add Scheduled Class';
    this.openModal('modalClass');
  }

  openEditClassModal(c) {
    document.getElementById('classEditId').value = c.id;
    document.getElementById('classNameInput').value = c.name;
    document.getElementById('classInstructorInput').value = c.instructor;
    document.getElementById('classDayInput').value = c.day_of_week;
    document.getElementById('classStartTimeInput').value = c.start_time;
    document.getElementById('classEndTimeInput').value = c.end_time;
    document.getElementById('classRoomInput').value = c.room || '';
    document.getElementById('classCapacityInput').value = c.capacity || 20;

    document.getElementById('modalClassTitle').textContent = 'Edit Class';
    this.openModal('modalClass');
  }

  async handleClassSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const formData = new FormData(form);
    const classId = formData.get('class_id');

    const payload = {
      name: formData.get('name'),
      instructor: formData.get('instructor'),
      day_of_week: formData.get('day_of_week'),
      start_time: formData.get('start_time'),
      end_time: formData.get('end_time'),
      room: formData.get('room'),
      capacity: Number(formData.get('capacity') || 20)
    };

    try {
      const url = classId ? `/api/classes/${classId}` : '/api/classes';
      const method = classId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        this.showToast('Failed to save class', 'danger');
        return;
      }

      this.showToast(classId ? 'Class updated' : 'Class added to timetable', 'success');
      this.closeModal('modalClass');
      this.loadClasses();
      this.loadDashboardStats();

    } catch (err) {
      this.showToast('Failed to save class', 'danger');
    }
  }

  async deleteClass(classId) {
    if (!confirm('Are you sure you want to remove this class from the schedule?')) return;
    try {
      const res = await fetch(`/api/classes/${classId}`, { method: 'DELETE' });
      if (res.ok) {
        this.showToast('Class deleted', 'success');
        this.loadClasses();
        this.loadDashboardStats();
      }
    } catch (err) {
      this.showToast('Failed to delete class', 'danger');
    }
  }

  // --- 6. RENEWALS & ALERTS ---
  async loadRenewalsAlerts() {
    try {
      const res = await fetch('/api/stats/dashboard');
      if (!res.ok) return;
      const stats = await res.json();

      // Expiring Table
      const expTbody = document.getElementById('expiringTableBody');
      const expiringList = stats.expiring_soon || [];

      if (expiringList.length === 0) {
        expTbody.innerHTML = `<tr><td colspan="6" class="text-muted text-center">No members expiring in next 7 days.</td></tr>`;
      } else {
        expTbody.innerHTML = expiringList.map(m => `
          <tr>
            <td><strong>${this.escapeHtml(m.full_name)}</strong></td>
            <td>${this.escapeHtml(m.phone)}</td>
            <td>${this.escapeHtml(m.plan_name)}</td>
            <td>${m.end_date}</td>
            <td><span class="badge badge-warning">${m.days_left} days</span></td>
            <td class="text-right">
              <button class="btn btn-sm btn-primary" onclick="app.openRenewModal(${m.id}, '${this.escapeHtml(m.full_name)}')">Renew</button>
            </td>
          </tr>
        `).join('');
      }

      // Expired Table
      const expiredRes = await fetch('/api/members?filter=expired');
      if (!expiredRes.ok) return;
      const expiredList = await expiredRes.json();

      const expiredTbody = document.getElementById('expiredTableBody');
      if (expiredList.length === 0) {
        expiredTbody.innerHTML = `<tr><td colspan="6" class="text-muted text-center">No expired members found.</td></tr>`;
      } else {
        expiredTbody.innerHTML = expiredList.map(m => {
          const sub = m.subscription;
          return `
            <tr>
              <td><strong>${this.escapeHtml(m.full_name)}</strong></td>
              <td>${this.escapeHtml(m.phone)}</td>
              <td>${this.escapeHtml(sub.plan_name || 'None')}</td>
              <td>${sub.end_date || '-'}</td>
              <td><span class="badge badge-danger">${sub.days_expired} days</span></td>
              <td class="text-right">
                <button class="btn btn-sm btn-primary" onclick="app.openRenewModal(${m.id}, '${this.escapeHtml(m.full_name)}')">Renew</button>
              </td>
            </tr>
          `;
        }).join('');
      }

    } catch (err) {
      console.error('Failed to load renewals:', err);
    }
  }

  // --- MODAL UTILITIES ---
  openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.remove('hidden');
  }

  closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.add('hidden');
  }

  // --- TOAST NOTIFICATIONS ---
  showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const icon = type === 'success' ? '✓' : (type === 'warning' ? '⚠️' : '✕');
    toast.innerHTML = `<span>${icon}</span> <span>${this.escapeHtml(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}

// Global App Instance
const app = new GymApp();
window.addEventListener('DOMContentLoaded', () => app.init());
