import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { leadSchema, type LeadForm } from "../lib/leadSchema";

type Step = "shipment" | "contact" | "done";
type Status = "idle" | "pinging" | "posting" | "error";

const shipmentFields = [
  "originZip",
  "destinationZip",
  "vehicleType",
  "shipDate",
] as const;
const contactFields = ["fullName", "email", "phone"] as const;

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const vehicleOptions = [
  { value: "car", label: "Car" },
  { value: "suv", label: "SUV" },
  { value: "truck", label: "Truck" },
  { value: "boat", label: "Boat" },
] as const;

export default function QuoteForm() {
  const [step, setStep] = useState<Step>("shipment");
  const [pingId, setPingId] = useState<string | null>(null);
  // NOTE: `price` is the /ping lead-marketplace value ($35–$74), NOT a consumer
  // shipping quote. It is lead economics, surfaced ONLY on the done state. Never
  // shown mid-flow. See README for the full lead-economics caveat.
  const [price, setPrice] = useState<number | null>(null);
  const [leadId, setLeadId] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<boolean | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneNote, setDoneNote] = useState<string | null>(null);

  const {
    register,
    trigger,
    getValues,
    formState: { errors },
  } = useForm<LeadForm>({
    resolver: zodResolver(leadSchema),
    mode: "onTouched",
    defaultValues: {
      originZip: "",
      destinationZip: "",
      vehicleType: "car",
      shipDate: "",
      fullName: "",
      email: "",
      phone: "",
    },
  });

  const describedBy = (name: keyof LeadForm) =>
    errors[name] ? `${name}-error` : undefined;

  async function onSubmitShipment() {
    const ok = await trigger(shipmentFields);
    if (!ok) return;

    setStatus("pinging");
    setErrorMsg(null);
    const { originZip, destinationZip, vehicleType, shipDate } = getValues();

    try {
      const res = await fetch("/api/ping", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ originZip, destinationZip, vehicleType, shipDate }),
      });

      if (!res.ok) {
        setStatus("error");
        setErrorMsg("We couldn't reach our carrier network. Please try again.");
        return;
      }

      const data = await res.json();

      if (data.accepted) {
        setPingId(data.pingId);
        setPrice(typeof data.price === "number" ? data.price : null);
        setAccepted(true);
        setStep("contact");
        setStatus("idle");
      } else {
        // Boat path: no instant matches. Advance, but with neutral copy and no pingId.
        setAccepted(false);
        setPingId(null);
        setPrice(null);
        setStep("contact");
        setStatus("idle");
      }
    } catch {
      setStatus("error");
      setErrorMsg("Something went wrong on our side. Please try again.");
    }
  }

  async function onSubmitContact() {
    const ok = await trigger(contactFields);
    if (!ok) return;

    // Rejected (boat) path or missing pingId: skip the post entirely.
    if (accepted === false || !pingId) {
      setDoneNote("We've got your details and will be in touch.");
      setStep("done");
      setStatus("idle");
      return;
    }

    setStatus("posting");
    setErrorMsg(null);

    try {
      const res = await fetch("/api/lead", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pingId, ...getValues() }),
      });

      if (res.status === 409) {
        setDoneNote(
          "It looks like you already requested a quote for this. We'll be in touch.",
        );
        setStep("done");
        setStatus("idle");
        return;
      }

      if (!res.ok) {
        setStatus("error");
        setErrorMsg("We couldn't confirm your request. Please try again.");
        return;
      }

      const data = await res.json();
      if (data.confirmed) {
        setLeadId(data.leadId ?? null);
        setDoneNote(null);
        setStep("done");
        setStatus("idle");
      } else {
        setStatus("error");
        setErrorMsg("We couldn't confirm your request. Please try again.");
      }
    } catch {
      setStatus("error");
      setErrorMsg("Something went wrong on our side. Please try again.");
    }
  }

  return (
    <div className="card">
      {/* ---------- STEP 1: shipment ---------- */}
      {step === "shipment" && (
        <div className="state state--step1">
          <div className="card-head">
            <h2 className="h3">Where are you shipping your car?</h2>
          </div>

          {status === "error" && errorMsg && (
            <p className="form-error" role="alert">
              {errorMsg}
            </p>
          )}

          <div className="field-row">
            <div className="field">
              <label className="lbl" htmlFor="originZip">
                From (ZIP)
              </label>
              <input
                id="originZip"
                inputMode="numeric"
                autoComplete="postal-code"
                placeholder="e.g. 98101"
                aria-invalid={errors.originZip ? "true" : undefined}
                aria-describedby={describedBy("originZip")}
                {...register("originZip")}
              />
              {errors.originZip && (
                <span className="err" id="originZip-error">
                  {errors.originZip.message}
                </span>
              )}
            </div>
            <div className="field">
              <label className="lbl" htmlFor="destinationZip">
                To (ZIP)
              </label>
              <input
                id="destinationZip"
                inputMode="numeric"
                autoComplete="postal-code"
                placeholder="e.g. 33101"
                aria-invalid={errors.destinationZip ? "true" : undefined}
                aria-describedby={describedBy("destinationZip")}
                {...register("destinationZip")}
              />
              {errors.destinationZip && (
                <span className="err" id="destinationZip-error">
                  {errors.destinationZip.message}
                </span>
              )}
            </div>
          </div>

          <fieldset className="seg">
            <legend>Vehicle type</legend>
            <div className="seg-track">
              {vehicleOptions.map((opt) => (
                <label className="seg-opt" key={opt.value}>
                  <input
                    type="radio"
                    value={opt.value}
                    {...register("vehicleType")}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="field">
            <label className="lbl" htmlFor="shipDate">
              Approx. ship date
            </label>
            <input
              id="shipDate"
              type="date"
              aria-invalid={errors.shipDate ? "true" : undefined}
              aria-describedby={describedBy("shipDate")}
              {...register("shipDate")}
            />
            {errors.shipDate && (
              <span className="err" id="shipDate-error">
                {errors.shipDate.message}
              </span>
            )}
          </div>

          <button
            className="btn"
            type="button"
            onClick={onSubmitShipment}
            disabled={status === "pinging"}
          >
            {status === "pinging" ? "Checking carriers…" : "Get my free quote"}
          </button>
          <p className="cta-micro">Free quote · No obligation · Takes 60 seconds</p>
        </div>
      )}

      {/* ---------- STEP 2: contact ---------- */}
      {step === "contact" && (
        <div className="state state--step2">
          {accepted ? (
            <div className="accept-banner">
              <svg className="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                <path d="m9 11 3 3L22 4"></path>
              </svg>
              <div>
                <h3 className="h3">Carriers are available for your route.</h3>
                <p className="micro">Add your contact details to get your quote.</p>
              </div>
            </div>
          ) : (
            <div className="accept-banner neutral">
              <svg className="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10"></circle>
                <path d="M12 16v-4"></path>
                <path d="M12 8h.01"></path>
              </svg>
              <div>
                <h3 className="h3">We don't have instant carrier matches for this yet.</h3>
                <p className="micro">Leave your details and our team will follow up.</p>
              </div>
            </div>
          )}

          <div className="card-head">
            <h2 className="h3">Almost done. Where should we send your quote?</h2>
          </div>

          {status === "error" && errorMsg && (
            <p className="form-error" role="alert">
              {errorMsg}
            </p>
          )}

          <div className="field">
            <label className="lbl" htmlFor="fullName">
              Full name
            </label>
            <input
              id="fullName"
              type="text"
              autoComplete="name"
              placeholder="Jordan Avery"
              aria-invalid={errors.fullName ? "true" : undefined}
              aria-describedby={describedBy("fullName")}
              {...register("fullName")}
            />
            {errors.fullName && (
              <span className="err" id="fullName-error">
                {errors.fullName.message}
              </span>
            )}
          </div>
          <div className="field">
            <label className="lbl" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@email.com"
              aria-invalid={errors.email ? "true" : undefined}
              aria-describedby={describedBy("email")}
              {...register("email")}
            />
            {errors.email && (
              <span className="err" id="email-error">
                {errors.email.message}
              </span>
            )}
          </div>
          <div className="field">
            <label className="lbl" htmlFor="phone">
              Phone
            </label>
            <input
              id="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="(555) 555-5555"
              aria-invalid={errors.phone ? "true" : undefined}
              aria-describedby={describedBy("phone")}
              {...register("phone")}
            />
            {errors.phone && (
              <span className="err" id="phone-error">
                {errors.phone.message}
              </span>
            )}
          </div>

          <div className="reassure">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
            </svg>
            <p className="micro">We only use this to match you with carriers. No spam, ever.</p>
          </div>

          <button
            className="btn"
            type="button"
            onClick={onSubmitContact}
            disabled={status === "posting"}
          >
            {status === "posting" ? "Sending…" : "Get my quote"}
          </button>
          <button
            className="back-link"
            type="button"
            onClick={() => {
              setStatus("idle");
              setErrorMsg(null);
              setStep("shipment");
            }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 18-6-6 6-6"></path>
            </svg>
            Back
          </button>
        </div>
      )}

      {/* ---------- DONE: confirmation ---------- */}
      {step === "done" && (
        <div className="state state--done">
          <div className="confirm">
            <svg className="check" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10"></circle>
              <path d="m8 12 2.5 2.5L16 9"></path>
            </svg>
            <h2 className="h2">You're matched.</h2>
            <p className="body">
              {doneNote ??
                "A licensed carrier will follow up shortly with your final quote for your route."}
            </p>

            {/* Price (lead-marketplace value) is surfaced ONLY here, at confirmation. */}
            {price !== null && (
              <div className="price-block">
                <div className="plabel">Estimated quote</div>
                <div className="pfig tnum">{usd.format(price)}</div>
                <div className="pcap">Final price confirmed by your assigned carrier.</div>
              </div>
            )}

            {leadId && (
              <p className="ref">
                Confirmation #: <span className="tnum">{leadId}</span>
              </p>
            )}
            <p className="secondary">
              Questions? Call <a href="tel:+18885550142">(888) 555-0142</a>.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
