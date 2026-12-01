// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/**
 * @title TillFXRegistry
 * @notice On-chain Confirmation of Payee and tamper-proof settlement registry for TillFX on Celo Mainnet.
 * @dev Locks verified shop and supplier payout addresses on-chain so QR codes, checkout links,
 *      or prompt-injected supplier bills can never redirect funds to an attacker's wallet.
 */
contract TillFXRegistry {
    uint8 public constant KIND_CUSTOMER_CHECKOUT = 1;
    uint8 public constant KIND_SUPPLIER_PAYOUT = 2;
    uint8 public constant KIND_TREASURY_SWEEP = 3;

    struct Shop {
        address owner;
        address payoutAddress;
        address treasuryWallet;
        address agentWallet;
        string name;
        bool paused;
        bool exists;
    }

    struct Supplier {
        string name;
        address payoutAddress;
        uint256 maxAutoPayMinor;
        bool active;
        bool exists;
    }

    struct Settlement {
        bytes32 shopId;
        bytes32 supplierId;
        address token;
        uint256 amountMinor;
        address recipient;
        bytes32 fxTxHash;
        uint64 recordedAt;
        uint8 kind;
        bool exists;
    }

    mapping(bytes32 => Shop) public shops;
    mapping(bytes32 => mapping(bytes32 => Supplier)) public suppliers;
    mapping(bytes32 => Settlement) public settlements;

    error ShopAlreadyExists(bytes32 shopId);
    error ShopNotFound(bytes32 shopId);
    error ShopIsPaused(bytes32 shopId);
    error NotShopOwner(address caller);
    error NotAuthorizedRecorder(address caller);
    error InvalidAddress();
    error EmptyName();
    error SupplierAlreadyExists(bytes32 shopId, bytes32 supplierId);
    error SupplierNotFound(bytes32 shopId, bytes32 supplierId);
    error SupplierIsInactive(bytes32 shopId, bytes32 supplierId);
    error PayeeMismatch(address expected, address actual);
    error ZeroAmount();
    error SettlementAlreadyRecorded(bytes32 refId);

    event ShopRegistered(
        bytes32 indexed shopId,
        address indexed owner,
        address payoutAddress,
        address treasuryWallet,
        address agentWallet,
        string name
    );
    event ShopPayoutUpdated(bytes32 indexed shopId, address indexed newPayoutAddress);
    event ShopTreasuryUpdated(bytes32 indexed shopId, address indexed newTreasuryWallet);
    event ShopAgentUpdated(bytes32 indexed shopId, address indexed newAgentWallet);
    event ShopPauseChanged(bytes32 indexed shopId, bool paused);

    event SupplierRegistered(
        bytes32 indexed shopId,
        bytes32 indexed supplierId,
        address indexed payoutAddress,
        uint256 maxAutoPayMinor,
        string name
    );
    event SupplierUpdated(
        bytes32 indexed shopId,
        bytes32 indexed supplierId,
        address indexed newPayoutAddress,
        uint256 newMaxAutoPayMinor
    );
    event SupplierStatusChanged(bytes32 indexed shopId, bytes32 indexed supplierId, bool active);

    event SettlementRecorded(
        bytes32 indexed shopId,
        bytes32 indexed refId,
        bytes32 indexed supplierId,
        address token,
        uint256 amountMinor,
        address recipient,
        bytes32 fxTxHash,
        uint8 kind
    );

    modifier onlyShopOwner(bytes32 shopId) {
        Shop storage shop = shops[shopId];
        if (!shop.exists) revert ShopNotFound(shopId);
        if (msg.sender != shop.owner) revert NotShopOwner(msg.sender);
        _;
    }

    /**
     * @notice Register a new shop with verified payout, treasury (Altana), and ERC-8004 agent addresses.
     */
    function registerShop(
        bytes32 shopId,
        string calldata name,
        address payoutAddress,
        address treasuryWallet,
        address agentWallet
    ) external {
        if (shops[shopId].exists) revert ShopAlreadyExists(shopId);
        if (bytes(name).length == 0) revert EmptyName();
        if (payoutAddress == address(0) || treasuryWallet == address(0) || agentWallet == address(0)) {
            revert InvalidAddress();
        }

        shops[shopId] = Shop({
            owner: msg.sender,
            payoutAddress: payoutAddress,
            treasuryWallet: treasuryWallet,
            agentWallet: agentWallet,
            name: name,
            paused: false,
            exists: true
        });

        emit ShopRegistered(shopId, msg.sender, payoutAddress, treasuryWallet, agentWallet, name);
    }

    function updateShopPayout(bytes32 shopId, address newPayoutAddress) external onlyShopOwner(shopId) {
        if (newPayoutAddress == address(0)) revert InvalidAddress();
        shops[shopId].payoutAddress = newPayoutAddress;
        emit ShopPayoutUpdated(shopId, newPayoutAddress);
    }

    function updateShopTreasury(bytes32 shopId, address newTreasuryWallet) external onlyShopOwner(shopId) {
        if (newTreasuryWallet == address(0)) revert InvalidAddress();
        shops[shopId].treasuryWallet = newTreasuryWallet;
        emit ShopTreasuryUpdated(shopId, newTreasuryWallet);
    }

    function updateShopAgent(bytes32 shopId, address newAgentWallet) external onlyShopOwner(shopId) {
        if (newAgentWallet == address(0)) revert InvalidAddress();
        shops[shopId].agentWallet = newAgentWallet;
        emit ShopAgentUpdated(shopId, newAgentWallet);
    }

    function setShopPaused(bytes32 shopId, bool paused) external onlyShopOwner(shopId) {
        shops[shopId].paused = paused;
        emit ShopPauseChanged(shopId, paused);
    }

    /**
     * @notice Lock a verified supplier's payout address and auto-pay ceiling on-chain.
     */
    function registerSupplier(
        bytes32 shopId,
        bytes32 supplierId,
        string calldata name,
        address payoutAddress,
        uint256 maxAutoPayMinor
    ) external onlyShopOwner(shopId) {
        if (suppliers[shopId][supplierId].exists) revert SupplierAlreadyExists(shopId, supplierId);
        if (bytes(name).length == 0) revert EmptyName();
        if (payoutAddress == address(0)) revert InvalidAddress();

        suppliers[shopId][supplierId] = Supplier({
            name: name,
            payoutAddress: payoutAddress,
            maxAutoPayMinor: maxAutoPayMinor,
            active: true,
            exists: true
        });

        emit SupplierRegistered(shopId, supplierId, payoutAddress, maxAutoPayMinor, name);
    }

    function updateSupplier(
        bytes32 shopId,
        bytes32 supplierId,
        address newPayoutAddress,
        uint256 newMaxAutoPayMinor
    ) external onlyShopOwner(shopId) {
        Supplier storage supplier = suppliers[shopId][supplierId];
        if (!supplier.exists) revert SupplierNotFound(shopId, supplierId);
        if (newPayoutAddress == address(0)) revert InvalidAddress();

        supplier.payoutAddress = newPayoutAddress;
        supplier.maxAutoPayMinor = newMaxAutoPayMinor;
        emit SupplierUpdated(shopId, supplierId, newPayoutAddress, newMaxAutoPayMinor);
    }

    function setSupplierActive(
        bytes32 shopId,
        bytes32 supplierId,
        bool active
    ) external onlyShopOwner(shopId) {
        Supplier storage supplier = suppliers[shopId][supplierId];
        if (!supplier.exists) revert SupplierNotFound(shopId, supplierId);
        supplier.active = active;
        emit SupplierStatusChanged(shopId, supplierId, active);
    }

    /**
     * @notice Confirmation of Payee check for customer & x402 checkouts.
     */
    function verifyShopPayee(bytes32 shopId, address candidateAddress)
        external
        view
        returns (bool valid, string memory name, bool paused)
    {
        Shop storage shop = shops[shopId];
        if (!shop.exists) return (false, "", false);
        bool matches = (candidateAddress == shop.payoutAddress || candidateAddress == shop.treasuryWallet);
        return (matches && !shop.paused, shop.name, shop.paused);
    }

    /**
     * @notice Confirmation of Payee & auto-pay threshold check for supplier bills.
     */
    function verifySupplierPayee(
        bytes32 shopId,
        bytes32 supplierId,
        address candidateAddress,
        uint256 amountMinor
    )
        external
        view
        returns (
            bool valid,
            bool needsOwnerApproval,
            string memory supplierName,
            address lockedPayoutAddress
        )
    {
        Shop storage shop = shops[shopId];
        if (!shop.exists || shop.paused) return (false, true, "", address(0));

        Supplier storage supplier = suppliers[shopId][supplierId];
        if (!supplier.exists || !supplier.active) return (false, true, supplier.name, supplier.payoutAddress);

        bool addressMatches = (candidateAddress == supplier.payoutAddress);
        bool exceedsAutoCap = (amountMinor > supplier.maxAutoPayMinor);
        return (addressMatches, exceedsAutoCap, supplier.name, supplier.payoutAddress);
    }

    /**
     * @notice Record a verified checkout, FX sweep, or supplier payout on-chain.
     * @dev Enforces payee address match and prevents duplicate settlement recording.
     */
    function recordSettlement(
        bytes32 shopId,
        bytes32 refId,
        bytes32 supplierId,
        address token,
        uint256 amountMinor,
        address recipient,
        bytes32 fxTxHash,
        uint8 kind
    ) external {
        Shop storage shop = shops[shopId];
        if (!shop.exists) revert ShopNotFound(shopId);
        if (shop.paused) revert ShopIsPaused(shopId);
        if (msg.sender != shop.owner && msg.sender != shop.agentWallet) {
            revert NotAuthorizedRecorder(msg.sender);
        }
        if (settlements[refId].exists) revert SettlementAlreadyRecorded(refId);
        if (token == address(0) || recipient == address(0)) revert InvalidAddress();
        if (amountMinor == 0) revert ZeroAmount();

        if (kind == KIND_SUPPLIER_PAYOUT) {
            Supplier storage supplier = suppliers[shopId][supplierId];
            if (!supplier.exists) revert SupplierNotFound(shopId, supplierId);
            if (!supplier.active) revert SupplierIsInactive(shopId, supplierId);
            if (recipient != supplier.payoutAddress) {
                revert PayeeMismatch(supplier.payoutAddress, recipient);
            }
        } else {
            if (recipient != shop.payoutAddress && recipient != shop.treasuryWallet) {
                revert PayeeMismatch(shop.payoutAddress, recipient);
            }
        }

        settlements[refId] = Settlement({
            shopId: shopId,
            supplierId: supplierId,
            token: token,
            amountMinor: amountMinor,
            recipient: recipient,
            fxTxHash: fxTxHash,
            recordedAt: uint64(block.timestamp),
            kind: kind,
            exists: true
        });

        emit SettlementRecorded(shopId, refId, supplierId, token, amountMinor, recipient, fxTxHash, kind);
    }
}
