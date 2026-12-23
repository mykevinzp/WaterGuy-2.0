import Link from "next/link";
import { WaterLevel } from "@/components/Brand";
import ThemeToggle from "@/components/ThemeToggle";
import InstallApp from "@/components/InstallApp";
import Image from "next/image";

// Entry point. Each role has its own sign-up path, so there is no toggle on one form.
export default function SignUpChooser() {
  return (
    <div className="wg-app">
      <div className="wg-welcome">
        <div className="wg-band">
          <Image src="/logo.png" width={768} height={512} alt="Water Guy" className="wg-band-logo" />
          <ThemeToggle />
        </div>

        <div className="wg-sheet">
          <span className="wg-pill">Lagos, Nigeria</span>

          <div className="wg-sheet-head">
            <div>
              <h1 className="wg-title">Create your account</h1>
              <p className="wg-lede">Choose how you will use Water Guy.</p>
            </div>
            <WaterLevel pct={60} />
          </div>

          <Link href="/sign-up/customer" className="wg-primary wg-linkbtn">I need water delivered</Link>
          <p className="wg-muted wg-hint">Request bags to your gate. Pay the supplier at handover.</p>

          <Link href="/sign-up/supplier" className="wg-btn-outline">I supply water</Link>
          <p className="wg-muted wg-hint">Take requests near you. Hand over bags with the PIN.</p>

          <p className="wg-muted wg-foot">Already registered? <Link href="/sign-in">Sign in</Link></p>
          <InstallApp />
        </div>
      </div>
    </div>
  );
}
