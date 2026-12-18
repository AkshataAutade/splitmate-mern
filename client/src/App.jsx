import { useEffect, useState } from 'react';
import axios from 'axios';

const API_URL = 'http://localhost:5000/api/expenses';

function App() {
  const [roommates, setRoommates] = useState(['Akshata', 'Rahul', 'Sneha']);
  const [newRoommate, setNewRoommate] = useState('');
  const [expenses, setExpenses] = useState([]);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Groceries');
  const [paidBy, setPaidBy] = useState('Akshata');
  const [splitBetween, setSplitBetween] = useState(['Akshata', 'Rahul', 'Sneha']);
  const [activeViewer, setActiveViewer] = useState('Akshata'); // New state for active viewer

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchExpenses = async () => {
    try {
      setLoading(true);
      const res = await axios.get(API_URL);
      setExpenses(res.data);
      setError('');
    } catch (err) {
      setError('Cannot connect to server. Make sure backend is running on port 5000.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpenses();
  }, []);

  const handleAddRoommate = (e) => {
    e.preventDefault();
    const trimmed = newRoommate.trim();
    if (!trimmed || roommates.includes(trimmed)) return;
    const updated = [...roommates, trimmed];
    setRoommates(updated);
    setSplitBetween(updated);
    setNewRoommate('');
  };

  const handleRemoveRoommate = (name) => {
    if (roommates.length <= 1) return;
    const updated = roommates.filter((r) => r !== name);
    setRoommates(updated);
    setSplitBetween(splitBetween.filter((s) => s !== name));
    if (paidBy === name) setPaidBy(updated[0]);
  };

  const toggleSplitMember = (member) => {
    if (splitBetween.includes(member)) {
      setSplitBetween(splitBetween.filter((m) => m !== member));
    } else {
      setSplitBetween([...splitBetween, member]);
    }
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    setError('');

    if (!title.trim() || !amount || Number(amount) <= 0) {
      setError('Please enter a valid expense title and amount greater than 0.');
      return;
    }

    if (splitBetween.length === 0) {
      setError('Please select at least one roommate to split this expense with.');
      return;
    }

    try {
      await axios.post(API_URL, {
        title,
        amount: Number(amount),
        category,
        paidBy,
        splitBetween,
      });
      setTitle('');
      setAmount('');
      fetchExpenses();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add expense');
    }
  };

  const handleMarkPaid = async (expenseId, member) => {
    const confirmed = window.confirm(
      `Confirm that payment from ${member} has actually been received?`
    );
    if (!confirmed) return;

    try {
      await axios.patch(`${API_URL}/${expenseId}/pay`, { member });
      fetchExpenses();
    } catch (err) {
      setError('Failed to update payment status');
    }
  };

  const handleDeleteExpense = async (expenseId) => {
    try {
      await axios.delete(`${API_URL}/${expenseId}`);
      fetchExpenses();
    } catch (err) {
      setError('Failed to delete expense');
    }
  };

     const buildReminderText = (debtor, creditor, amountOwed, expenseTitle) => {
    return (
      'Hi ' +
      debtor +
      ', gentle reminder from SplitMate: You owe Rs.' +
      amountOwed +
      ' to ' +
      creditor +
      ' for "' +
      expenseTitle +
      '". Please settle when free!'
    );
  };

    const getWhatsAppUrl = (debtor, creditor, amountOwed, expenseTitle) => {
    const params = new URLSearchParams();
    params.set('text', buildReminderText(debtor, creditor, amountOwed, expenseTitle));
    return 'https://whatsapp.com?' + params.toString();
  };

  const handleCopyReminder = async (key, debtor, creditor, amountOwed, expenseTitle) => {
    const text = buildReminderText(debtor, creditor, amountOwed, expenseTitle);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 2500);
    } catch (err) {
      window.prompt('Copy this reminder message:', text);
    }
  };




  const pendingDues = [];
  expenses.forEach((exp) => {
    exp.splits.forEach((s) => {
      if (!s.isPaid) {
        pendingDues.push({
          expenseId: exp._id,
          title: exp.title,
          paidBy: exp.paidBy,
          member: s.member,
          shareAmount: s.shareAmount,
        });
      }
    });
  });

  // Auto-offset mutual debts into net settlements
  const netMap = {};
  pendingDues.forEach(({ member, paidBy, shareAmount }) => {
    const [p1, p2] = [member, paidBy].sort();
    const key = `${p1}__${p2}`;
    if (!netMap[key]) netMap[key] = { p1, p2, balance: 0 };
    if (member === p1) {
      netMap[key].balance -= shareAmount;
    } else {
      netMap[key].balance += shareAmount;
    }
  });

  const netSettlements = Object.values(netMap)
    .filter((item) => Math.abs(item.balance) > 0.01)
    .map((item) =>
      item.balance > 0
        ? { from: item.p2, to: item.p1, amount: Number(item.balance.toFixed(2)) }
        : { from: item.p1, to: item.p2, amount: Number(Math.abs(item.balance).toFixed(2)) }
    );

  const handleSettlePair = async (personA, personB) => {
    const confirmed = window.confirm(
      `Confirm that ${personB} has actually received the net payment from ${personA}?`
    );
    if (!confirmed) return;

    try {
      const mutualDues = pendingDues.filter(
        (d) =>
          (d.member === personA && d.paidBy === personB) ||
          (d.member === personB && d.paidBy === personA)
      );
      await Promise.all(
        mutualDues.map((d) => axios.patch(`${API_URL}/${d.expenseId}/pay`, { member: d.member }))
      );
      fetchExpenses();
    } catch (err) {
      setError('Failed to settle net balance');
    }
  };

  // New function to handle net settlement for all
  const handleSettleAll = async () => {
    const confirmed = window.confirm(
      'Confirm that all unsettled splits should be marked as paid? This will settle all outstanding dues across all expenses.'
    );
    if (!confirmed) return;

    try {
      await axios.patch(`${API_URL}/settle-all`);
      fetchExpenses();
    } catch (err) {
      setError('Failed to settle all expenses');
    }
  };

  return (
    <div className="container">
      <header>
        <h1>SplitMate — Selective Roommate Expense Splitter</h1>
        <p>Split bills fairly only among participants & send instant payment reminders</p>
        
        {/* Active Viewer Dropdown */}
        <div className="viewer-selector" style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <label htmlFor="activeViewer" style={{ fontWeight: '600', color: '#3730a3' }}>
            Active Viewer:
          </label>
          <select 
            id="activeViewer" 
            value={activeViewer}
            onChange={(e) => setActiveViewer(e.target.value)}
            style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #d1d5db' }}
          >
            {roommates.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
      </header>

      {error && <div className="error-box">{error}</div>}

      <div className="card">
        <h2>1. Roommates in Group</h2>
        <div className="roommate-bar" style={{ marginBottom: '12px' }}>
          {roommates.map((r) => (
            <span key={r} className="roommate-chip">
              {r}
              {roommates.length > 1 && (
                <button type="button" onClick={() => handleRemoveRoommate(r)} title="Remove">
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
        <form onSubmit={handleAddRoommate} style={{ display: 'flex', gap: '8px', maxWidth: '360px' }}>
          <input
            type="text"
            placeholder="Add roommate name..."
            value={newRoommate}
            onChange={(e) => setNewRoommate(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">Add</button>
        </form>
      </div>

      <div className="card">
        <h2>2. Add Shared or Selective Expense</h2>
        <form onSubmit={handleAddExpense}>
          <div className="form-grid">
            <div>
              <label>Expense Title</label>
              <input
                type="text"
                placeholder="e.g., Milk & Bread, Wi-Fi Bill"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div>
              <label>Total Amount (₹)</label>
              <input
                type="number"
                placeholder="e.g., 600"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div>
              <label>Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="Groceries">Groceries</option>
                <option value="Food">Food</option>
                <option value="Utilities">Utilities</option>
                <option value="Rent">Rent</option>
                <option value="Medical">Medical</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label>Paid By</label>
              <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
                {roommates.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
          </div>

          <label><strong>Split Among (Uncheck anyone opting out):</strong></label>
          <div className="checkbox-group">
            {roommates.map((r) => (
              <label key={r} className="checkbox-label">
                <input
                  type="checkbox"
                  checked={splitBetween.includes(r)}
                  onChange={() => toggleSplitMember(r)}
                />
                {r}
              </label>
            ))}
          </div>

          <button type="submit" className="btn btn-primary">
            Save Expense {splitBetween.length > 0 && amount > 0
              ? `(₹${(Number(amount) / splitBetween.length).toFixed(2)} / person)`
              : ''}
          </button>
        </form>
      </div>

      <div className="card" style={{ borderLeft: '4px solid #2563eb' }}>
        <h2>Smart Net Settlements (Mutual Debts Auto-Offset)</h2>
        {netSettlements.length === 0 ? (
          <p style={{ color: '#15803d' }}>Zero net balances! Everyone is completely settled.</p>
        ) : (
          <div className="dues-grid">
            {netSettlements.map((s, idx) => (
              <div key={idx} className="due-item" style={{ background: '#eff6ff', borderColor: '#bfdbfe' }}>
                <div>
                  <strong>{s.from}</strong> pays <strong>{s.to}</strong>{' '}
                  <span style={{ color: '#1d4ed8', fontWeight: 'bold' }}>₹{s.amount}</span>
                </div>
                <div style={{ fontSize: '0.82rem', color: '#4b5563' }}>
                  Net amount after canceling mutual bills
                </div>
                                <div style={{ display: 'flex', gap: '8px', marginTop: '4px', flexWrap: 'wrap' }}>
                  <a
                    href={getWhatsAppUrl(s.from, s.to, s.amount, 'Net SplitMate Settlement')}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-whatsapp"
                    style={{ textDecoration: 'none', display: 'inline-block' }}
                  >
                    Remind Net on WhatsApp
                  </a>
                  {activeViewer === s.to && (
                    <button
                      className="btn btn-paid"
                      onClick={() => handleSettlePair(s.from, s.to)}
                    >
                      Confirm & Settle Net
                    </button>
                  )}
                </div>

              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <h2>3. Individual Pending Payments ({pendingDues.length})</h2>
        {pendingDues.length === 0 ? (
          <p style={{ color: '#15803d' }}>All caught up! No pending dues right now.</p>
        ) : (
          <div className="dues-grid">
            {pendingDues.map((due, idx) => (
              <div key={`${due.expenseId}-${due.member}-${idx}`} className="due-item">
                <div>
                  <strong>{due.member}</strong> owes <strong>{due.paidBy}</strong>{' '}
                  <span style={{ color: '#b45309', fontWeight: 'bold' }}>Rs.{due.shareAmount}</span>
                </div>
                <div style={{ fontSize: '0.85rem', color: '#4b5563' }}>For: {due.title}</div>
                <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                  <button
                    className="btn btn-whatsapp"
                    onClick={() =>
                      sendWhatsAppReminder(due.member, due.paidBy, due.shareAmount, due.title)
                    }
                  >
                    Remind on WhatsApp
                  </button>
                  {paidBy === due.member && (
                    <button
                      className="btn btn-paid"
                      onClick={() => handleMarkPaid(due.expenseId, due.member)}
                    >
                      Mark Paid
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

            <div className="card">
        <h2>4. Expense History</h2>
        {loading ? (
          <p>Loading expenses...</p>
        ) : expenses.length === 0 ? (
          <p style={{ color: '#6b7280' }}>No expenses logged yet. Add one above!</p>
        ) : (
          expenses.map((exp) => {
            const excludedMembers = roommates.filter(
              (r) => !exp.splits.some((s) => s.member === r)
            );

            return (
              <div key={exp._id} className="expense-card">
                <div className="expense-header">
                  <div>
                    <strong>{exp.title}</strong>
                    <span className="badge">{exp.category}</span>
                    <div style={{ fontSize: '0.88rem', color: '#4b5563', marginTop: '4px' }}>
                      Total: <strong>Rs.{exp.amount}</strong> • Paid by <strong>{exp.paidBy}</strong> •
                      Split among {exp.splits.length} {exp.splits.length === 1 ? 'person' : 'people'}
                    </div>
                    {excludedMembers.length > 0 && (
                      <div style={{ fontSize: '0.82rem', color: '#dc2626', marginTop: '2px' }}>
                        Opted out: {excludedMembers.join(', ')}
                      </div>
                    )}
                  </div>
                  <button
                    className="btn btn-delete"
                    onClick={() => handleDeleteExpense(exp._id)}
                  >
                    Delete
                  </button>
                </div>

                {exp.splits.map((s) => (
                  <div key={s._id || s.member} className="split-row">
                    <div>
                      {s.member}: <strong>Rs.{s.shareAmount}</strong>
                    </div>
                    {s.isPaid ? (
                      <div className="status-paid">Paid</div>
                    ) : (
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <div className="status-pending">Pending</div>
                        {activeViewer === exp.paidBy ? (
                          <button
                            className="btn btn-paid"
                            onClick={() => handleMarkPaid(exp._id, s.member)}
                          >
                            Confirm Paid
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.78rem', color: '#6b7280' }}>
                            Awaiting {exp.paidBy}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            );
          })
        )}
      </div>

    </div>
  );
}

export default App;