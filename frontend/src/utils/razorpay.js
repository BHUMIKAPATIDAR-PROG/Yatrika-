let loading = null;
/** Loads Razorpay Checkout once. Rejects if the script is blocked or offline. */
export function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.async = true;
    s.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error('Payment window failed to load.')));
    s.onerror = () => { loading = null; reject(new Error('Could not load the payment window. Check your internet connection or ad-blocker and try again.')); };
    document.body.appendChild(s);
  });
  return loading;
}
