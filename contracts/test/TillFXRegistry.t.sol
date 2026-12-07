// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {TillFXRegistry} from "../src/TillFXRegistry.sol";

interface Vm {
    function prank(address msgSender) external;
    function startPrank(address msgSender) external;
    function stopPrank() external;
    function expectRevert(bytes calldata revertData) external;
}

contract TillFXRegistryTest {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    TillFXRegistry internal registry;

    address internal owner = address(0x1111);
    address internal payout = address(0x2222);
    address internal treasury = address(0x3333);
    address internal agent = address(0x4444);
    address internal supplierWallet = address(0x5555);
    address internal attacker = address(0x9999);
    address internal cngn = address(0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f);
    address internal usdt = address(0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e);

    bytes32 internal shopId = keccak256("lagos-roast");
    bytes32 internal supplierId = keccak256("kano-beans");

    function setUp() public {
        registry = new TillFXRegistry();
        vm.prank(owner);
        registry.registerShop(shopId, "Lagos Roast Coffee", payout, treasury, agent);
    }

    function test_VerifyShopPayee() public view {
        (bool validPayout, string memory name1, bool paused1) = registry.verifyShopPayee(shopId, payout);
        assert(validPayout);
        assert(!paused1);
        assert(keccak256(bytes(name1)) == keccak256("Lagos Roast Coffee"));

        (bool validTreasury,,) = registry.verifyShopPayee(shopId, treasury);
        assert(validTreasury);

        (bool validAttacker,,) = registry.verifyShopPayee(shopId, attacker);
        assert(!validAttacker);
    }

    function test_RegisterAndVerifySupplierConfirmationOfPayee() public {
        vm.prank(owner);
        registry.registerSupplier(shopId, supplierId, "Kano Beans Ltd", supplierWallet, 15_000_000_000);

        // Legitimate bill within auto-pay ceiling (10,000 cNGN)
        (bool valid, bool needsApproval, string memory name, address locked) =
            registry.verifySupplierPayee(shopId, supplierId, supplierWallet, 10_000_000_000);
        assert(valid);
        assert(!needsApproval);
        assert(keccak256(bytes(name)) == keccak256("Kano Beans Ltd"));
        assert(locked == supplierWallet);

        // Legitimate supplier, but bill exceeds auto-pay cap -> escalates to owner
        (bool validHigh, bool needsApprovalHigh,,) =
            registry.verifySupplierPayee(shopId, supplierId, supplierWallet, 25_000_000_000);
        assert(validHigh);
        assert(needsApprovalHigh);

        // Prompt-injected attacker wallet address -> Confirmation of Payee fails!
        (bool validHijack,,, address lockedAfter) =
            registry.verifySupplierPayee(shopId, supplierId, attacker, 5_000_000_000);
        assert(!validHijack);
        assert(lockedAfter == supplierWallet);
    }

    function test_RecordSupplierSettlementBlocksAddressSpoofing() public {
        vm.prank(owner);
        registry.registerSupplier(shopId, supplierId, "Kano Beans Ltd", supplierWallet, 15_000_000_000);

        bytes32 refId = keccak256("bill-001");
        bytes32 fxHash = keccak256("textile-swap-001");
        uint8 supplierKind = registry.KIND_SUPPLIER_PAYOUT();

        // Attacker address cannot be recorded as a supplier payout
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(TillFXRegistry.PayeeMismatch.selector, supplierWallet, attacker));
        registry.recordSettlement(
            shopId, refId, supplierId, cngn, 10_000_000_000, attacker, fxHash, supplierKind
        );

        // Unauthorized caller cannot record settlement
        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSelector(TillFXRegistry.NotAuthorizedRecorder.selector, attacker));
        registry.recordSettlement(
            shopId, refId, supplierId, cngn, 10_000_000_000, supplierWallet, fxHash, supplierKind
        );

        // Authorized agent succeeds for locked supplier address
        vm.prank(agent);
        registry.recordSettlement(
            shopId, refId, supplierId, cngn, 10_000_000_000, supplierWallet, fxHash, supplierKind
        );

        // Duplicate settlement ref reverts
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(TillFXRegistry.SettlementAlreadyRecorded.selector, refId));
        registry.recordSettlement(
            shopId, refId, supplierId, cngn, 10_000_000_000, supplierWallet, fxHash, supplierKind
        );
    }

    function test_PauseShopAndRevokeSupplier() public {
        vm.startPrank(owner);
        registry.registerSupplier(shopId, supplierId, "Kano Beans Ltd", supplierWallet, 15_000_000_000);
        registry.setSupplierActive(shopId, supplierId, false);
        vm.stopPrank();

        (bool validInactive,,,) = registry.verifySupplierPayee(shopId, supplierId, supplierWallet, 1_000_000_000);
        assert(!validInactive);

        vm.prank(owner);
        registry.setShopPaused(shopId, true);

        (bool validPaused,, bool pausedFlag) = registry.verifyShopPayee(shopId, payout);
        assert(!validPaused);
        assert(pausedFlag);

        uint8 checkoutKind = registry.KIND_CUSTOMER_CHECKOUT();
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(TillFXRegistry.ShopIsPaused.selector, shopId));
        registry.recordSettlement(
            shopId, keccak256("order-001"), bytes32(0), usdt, 5_000_000, treasury, bytes32(0), checkoutKind
        );
    }

    function test_OnlyOwnerCanManageSuppliers() public {
        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSelector(TillFXRegistry.NotShopOwner.selector, attacker));
        registry.registerSupplier(shopId, supplierId, "Evil Co", attacker, 1_000_000);
    }

    function test_RevokedSupplierCannotRecordSettlement() public {
        vm.startPrank(owner);
        registry.registerSupplier(shopId, supplierId, "Kano Beans Ltd", supplierWallet, 15_000_000_000);
        registry.setSupplierActive(shopId, supplierId, false);
        vm.stopPrank();

        uint8 supplierKind = registry.KIND_SUPPLIER_PAYOUT();
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(TillFXRegistry.SupplierIsInactive.selector, shopId, supplierId));
        registry.recordSettlement(
            shopId,
            keccak256("revoked-bill-001"),
            supplierId,
            cngn,
            2_000_000_000,
            supplierWallet,
            keccak256("fx-revoked"),
            supplierKind
        );
    }

    function test_AttackerCannotHijackShopSettingsOrPause() public {
        vm.startPrank(owner);
        registry.registerSupplier(shopId, supplierId, "Kano Beans Ltd", supplierWallet, 15_000_000_000);
        vm.stopPrank();

        vm.startPrank(attacker);
        vm.expectRevert(abi.encodeWithSelector(TillFXRegistry.NotShopOwner.selector, attacker));
        registry.updateShopPayout(shopId, attacker);

        vm.expectRevert(abi.encodeWithSelector(TillFXRegistry.NotShopOwner.selector, attacker));
        registry.updateShopTreasury(shopId, attacker);

        vm.expectRevert(abi.encodeWithSelector(TillFXRegistry.NotShopOwner.selector, attacker));
        registry.updateShopAgent(shopId, attacker);

        vm.expectRevert(abi.encodeWithSelector(TillFXRegistry.NotShopOwner.selector, attacker));
        registry.setShopPaused(shopId, true);

        vm.expectRevert(abi.encodeWithSelector(TillFXRegistry.NotShopOwner.selector, attacker));
        registry.updateSupplier(shopId, supplierId, attacker, type(uint256).max);
        vm.stopPrank();
    }

    function test_CustomerCheckoutBlocksRedirectToAttacker() public {
        uint8 checkoutKind = registry.KIND_CUSTOMER_CHECKOUT();
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(TillFXRegistry.PayeeMismatch.selector, payout, attacker));
        registry.recordSettlement(
            shopId,
            keccak256("checkout-hijack-001"),
            bytes32(0),
            usdt,
            10_000_000,
            attacker,
            bytes32(0),
            checkoutKind
        );
    }
}
