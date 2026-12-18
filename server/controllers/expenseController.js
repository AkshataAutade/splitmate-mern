const Expense = require('../models/Expense');

const getExpenses = async (req, res) => {
  try {
    const expenses = await Expense.find().sort({ createdAt: -1 });
    res.status(200).json(expenses);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch expenses', error: error.message });
  }
};

const createExpense = async (req, res) => {
  try {
    const { title, amount, category, paidBy, splitBetween } = req.body;

    if (!title || !amount || !paidBy) {
      return res.status(400).json({ message: 'Title, amount, and payer are required.' });
    }

    if (!Array.isArray(splitBetween) || splitBetween.length === 0) {
      return res.status(400).json({ message: 'Select at least one roommate to split with.' });
    }

    const numericAmount = Number(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ message: 'Amount must be a positive number.' });
    }

    const amountCents = Math.round(numericAmount * 100);
    const splitCount = splitBetween.length;
    const baseCents = Math.floor(amountCents / splitCount);
    const remainderCents = amountCents % splitCount;

    const splits = splitBetween.map((member, index) => {
      const cents = baseCents + (index < remainderCents ? 1 : 0);
      const shareAmount = cents / 100;
      return {
        member,
        shareAmount,
        isPaid: member.trim().toLowerCase() === paidBy.trim().toLowerCase(),
      };
    });

    const expense = await Expense.create({
      title,
      amount: numericAmount,
      category: category || 'Other',
      paidBy,
      splits,
    });

    res.status(201).json(expense);
  } catch (error) {
    res.status(500).json({ message: 'Failed to create expense', error: error.message });
  }
};

const markSharePaid = async (req, res) => {
  try {
    const { member } = req.body;
    const expense = await Expense.findById(req.params.id);

    if (!expense) {
      return res.status(404).json({ message: 'Expense not found' });
    }

    const splitItem = expense.splits.find((s) => s.member === member);
    if (!splitItem) {
      return res.status(404).json({ message: 'Member not part of this expense' });
    }

    splitItem.isPaid = true;
    await expense.save();

    res.status(200).json(expense);
  } catch (error) {
    res.status(400).json({ message: 'Invalid request or ID', error: error.message });
  }
};

const settleAll = async (req, res) => {
  try {
    const expenses = await Expense.find();

    expenses.forEach((expense) => {
      expense.splits.forEach((split) => {
        if (!split.isPaid) {
          split.isPaid = true;
        }
      });
      expense.markModified('splits');
    });

    await Promise.all(expenses.map((expense) => expense.save()));

    res.status(200).json({ message: 'All unsettled splits marked as paid', expenses });
  } catch (error) {
    res.status(500).json({ message: 'Failed to settle all expenses', error: error.message });
  }
};

const deleteExpense = async (req, res) => {
  try {
    const expense = await Expense.findByIdAndDelete(req.params.id);
    if (!expense) {
      return res.status(404).json({ message: 'Expense not found' });
    }
    res.status(200).json({ message: 'Expense deleted successfully' });
  } catch (error) {
    res.status(400).json({ message: 'Invalid expense ID', error: error.message });
  }
};

module.exports = { getExpenses, createExpense, markSharePaid, settleAll, deleteExpense };