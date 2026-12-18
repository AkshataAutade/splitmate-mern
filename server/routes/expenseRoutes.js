const express = require('express');
const router = express.Router();
const {
  getExpenses,
  createExpense,
  markSharePaid,
  settleAll,
  deleteExpense,
} = require('../controllers/expenseController');

router.route('/').get(getExpenses).post(createExpense);
router.route('/:id/pay').patch(markSharePaid);
router.route('/api/expenses/settle-all').patch(settleAll);
router.route('/:id').delete(deleteExpense);

module.exports = router;
