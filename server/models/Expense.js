const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Expense title is required'],
      trim: true,
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [1, 'Amount must be at least 1'],
    },
    category: {
      type: String,
      enum: ['Groceries', 'Food', 'Utilities', 'Rent', 'Medical', 'Other'],
      default: 'Other',
    },
    paidBy: {
      type: String,
      required: [true, 'Payer name is required'],
      trim: true,
    },
    splits: [
      {
        member: { type: String, required: true },
        shareAmount: { type: Number, required: true },
        isPaid: { type: Boolean, default: false },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Expense', expenseSchema);
