// client/src/components/DonateModal.jsx
import React, { useEffect, useRef, useState } from 'react';
import { donationsAPI } from '../services/api'; // adjust import path if needed
import toast from 'react-hot-toast';

const DonateModal = ({ open, onClose, campaign }) => {
  const [amount, setAmount] = useState(campaign?.minimumDonation || 100);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [loading, setLoading] = useState(false);
  const backdropRef = useRef();

  useEffect(() => {
    if (open) {
      // reset defaults when opened
      setAmount(campaign?.minimumDonation || 100);
      setIsAnonymous(false);
    }
  }, [open, campaign]);

  if (!open) return null;

  const handleBackdropClick = (e) => {
    if (e.target === backdropRef.current) {
      onClose();
    }
  };

  const openRazorpayCheckout = (order, donationId, prefill = {}) => {
    if (typeof window === 'undefined' || !window.Razorpay) {
      toast.error('Payment SDK not available. Make sure Razorpay script is loaded.');
      return;
    }

    const options = {
      key: import.meta.env.VITE_RAZORPAY_KEY_ID || window.__RAZORPAY_KEY_ID__ || '',
      amount: order.amount,
      currency: order.currency || 'INR',
      name: 'DonorHub',
      description: `Donation to ${campaign?.title || 'campaign'}`,
      order_id: order.id,
      prefill: {
        name: prefill.fullName || (window?.APP_USER?.fullName || ''),
        email: prefill.email || (window?.APP_USER?.email || ''),
      },
      notes: {
        campaignId: campaign?._id || campaign?.id,
        donationId: donationId || (order?.notes && order.notes.donationId) || null,
      },
      handler: async function (response) {
        // response contains: razorpay_payment_id, razorpay_order_id, razorpay_signature
        setLoading(true);
        try {
          await donationsAPI.verifyPayment({
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
            donationId: donationId || (order?.notes && order.notes.donationId) || null,
          });

          toast.success('Thank you — donation completed!');
          onClose();
        } catch (err) {
          console.error('Payment verify error', err);
          toast.error(err?.response?.data?.message || 'Payment verification failed. Please contact support.');
        } finally {
          setLoading(false);
        }
      },
      modal: {
        ondismiss: function () {
          // Optional: you could notify backend about abandoned orders if you want
          // e.g. call an endpoint to mark donation order as abandoned
        },
      },
      theme: {
        color: '#4f46e5',
      },
    };

    try {
      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      console.error('Razorpay open error', err);
      toast.error('Unable to open payment window. Please try again.');
    }
  };

  const handleDonate = async (e) => {
    e.preventDefault();
    if (Number(amount) <= 0) {
      return toast.error('Enter a valid amount');
    }

    setLoading(true);
    try {
      // create donation order on backend
      const payload = {
        campaignId: campaign._id || campaign.id,
        amount: Number(amount),
        isAnonymous,
        message: '',
      };

      const res = await donationsAPI.createOrder(payload);
      // Normalize response shapes: res.data.data.order  OR res.data.order OR res.data.data
      const dataLayer = res?.data?.data || res?.data || {};
      const razorOrder = dataLayer.order || dataLayer.orderDetails || dataLayer;
      const donationId = dataLayer.donationId || dataLayer.donation_id || dataLayer.donation?.id || null;

      if (!razorOrder || !razorOrder.id) {
        console.error('createDonationOrder returned invalid order:', res);
        throw new Error('Failed to create donation order. Please try again later.');
      }

      // Attach donation id into notes if not present
      if (!razorOrder.notes) razorOrder.notes = {};
      razorOrder.notes.donationId = donationId || razorOrder.notes.donationId || null;

      // open razorpay with prefill info (if any)
      const prefill = {
        fullName: (window?.APP_USER && window.APP_USER.fullName) || '',
        email: (window?.APP_USER && window.APP_USER.email) || '',
      };

      openRazorpayCheckout(razorOrder, donationId, prefill);
    } catch (err) {
      console.error('donation create error', err);
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        'Unable to create donation order.';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      ref={backdropRef}
      onMouseDown={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      aria-modal="true"
      role="dialog"
    >
      <div className="bg-white rounded-lg w-[90%] max-w-lg p-6 shadow-lg" onMouseDown={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-semibold mb-4">Donate to {campaign?.title || 'this campaign'}</h3>

        <form onSubmit={handleDonate} className="space-y-4">
          <div>
            <label className="text-sm block mb-1">Amount (INR)</label>
            <input
              type="number"
              min={campaign?.minimumDonation || 1}
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full border rounded p-2"
            />
            <p className="text-xs text-gray-500 mt-1">
              Minimum {campaign?.minimumDonation ? `₹${campaign.minimumDonation}` : '₹1'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input id="anon" type="checkbox" checked={isAnonymous} onChange={(e) => setIsAnonymous(e.target.checked)} />
            <label htmlFor="anon" className="text-sm">Donate anonymously</label>
          </div>

          <div className="flex justify-end gap-3 mt-4">
            <button type="button" onClick={onClose} className="px-4 py-2 border rounded-full">Cancel</button>
            <button disabled={loading} type="submit" className="px-6 py-2 bg-blue-600 text-white rounded-full">
              {loading ? 'Processing...' : 'Donate securely'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default DonateModal;
