import { Button } from '@/v0/components/ui-kit/button'
import { Modal } from '@/v0/components/ui-kit/dialog'
import { useStoreChrome } from './store-chrome'

/**
 * THRIFTED is a single-owner store. Public seller onboarding and buy-back
 * requests are not supported by the backend, so this dialog only explains
 * that honestly and never fakes a submission.
 */
export function SellDialog() {
  const { sellOpen, setSellOpen } = useStoreChrome()

  return (
    <Modal
      open={sellOpen}
      onOpenChange={setSellOpen}
      title="THRIFTED is a single-owner store"
      description="Selling to THRIFTED is not open to the public right now."
      size="sm"
    >
      <p className="text-sm font-medium leading-relaxed text-muted-foreground">
        All pieces in the stall are sourced and listed by the THRIFTED owner. There is no public
        seller sign-up or buy-back desk, and no request will be submitted from this page.
      </p>
      <Button variant="gold" size="lg" className="mt-5 w-full" onClick={() => setSellOpen(false)}>
        Back to shopping
      </Button>
    </Modal>
  )
}
