require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const Razorpay = require('razorpay');
const crypto = require('crypto');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(bodyParser.json());

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
});

const ORDERS = {};

app.post('/create-order', async (req, res) => {
  try {
    const { cart, customer } = req.body;
    if (!cart || !customer) return res.json({ success: false });
    let total = 0; cart.forEach(i => total += i.price * i.qty);
    const amount = Math.round(total * 100);
    const order = await razorpay.orders.create({ amount, currency: 'INR', receipt: 'rcpt_' + Date.now() });
    const localOrderId = 'ORD_' + Date.now();
    ORDERS[localOrderId] = { cart, customer, razorpay_order_id: order.id, amount, status: 'CREATED' };
    res.json({ success: true, order, key: process.env.RAZORPAY_KEY_ID, localOrderId });
  } catch (err) { res.json({ success: false, error: err.message }); }
});

app.post('/verify-payment', (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  const body = razorpay_order_id + "|" + razorpay_payment_id;
  const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(body).digest('hex');
  if (expected === razorpay_signature) {
    const local = Object.values(ORDERS).find(o => o.razorpay_order_id === razorpay_order_id);
    if (local) { local.status = 'PAID'; local.payment = { id: razorpay_payment_id }; }
    return res.json({ success: true, orderId: local ? local.localOrderId : 'ORD_' + Date.now() });
  } else res.json({ success: false, msg: 'Invalid signature' });
});

app.listen(process.env.PORT || 3000, () => console.log('Server running on port 3000'));
