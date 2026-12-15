// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract DigDeep {
    struct Offer {
        uint256 id;
        address maker;
        uint8 give;
        uint256 amount;
        uint8 want;
        uint256 price;
    }

    address public immutable issuer;
    mapping(bytes32 => bool) public claimed;
    mapping(address => uint256[9]) private inventory;
    mapping(address => uint256[5]) private upgrades;
    uint256[3] private city;
    Offer[] private active;
    mapping(uint256 => uint256) private indexPlusOne;
    uint256 private nextId = 1;

    event Claimed(address indexed miner, bytes32 indexed batch, uint256[9] amounts);
    event Posted(uint256 indexed id, address indexed maker);
    event Closed(uint256 indexed id, address indexed by, bool traded);
    event Crafted(address indexed miner, uint8 item);
    event Donated(address indexed miner, uint8 ore, uint256 amount);

    constructor(address signer) {
        require(signer != address(0), "Issuer required");
        issuer = signer;
    }

    function claim(bytes32 batch, uint256[9] calldata amounts, uint8 v, bytes32 r, bytes32 s) external {
        require(!claimed[batch], "Already claimed");
        bytes32 digest = keccak256(abi.encode(block.chainid, address(this), msg.sender, batch, amounts));
        bytes32 message = keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", digest));
        require(ecrecover(message, v, r, s) == issuer, "Bad voucher");
        claimed[batch] = true;
        for (uint256 i; i < 9; ++i) inventory[msg.sender][i] += amounts[i];
        emit Claimed(msg.sender, batch, amounts);
    }

    function createOffer(uint8 give, uint256 amount, uint8 want, uint256 price) external {
        require(give < 9 && want < 9 && give != want && amount > 0 && price > 0 && price <= 1000000, "Invalid offer");
        inventory[msg.sender][give] -= amount;
        uint256 id = nextId++;
        active.push(Offer(id, msg.sender, give, amount, want, price));
        indexPlusOne[id] = active.length;
        emit Posted(id, msg.sender);
    }

    function take(uint256 id) private returns (Offer memory offer) {
        uint256 pos = indexPlusOne[id];
        require(pos != 0, "Offer closed");
        offer = active[pos - 1];
        if (pos != active.length) {
            Offer memory last = active[active.length - 1];
            active[pos - 1] = last;
            indexPlusOne[last.id] = pos;
        }
        active.pop();
        delete indexPlusOne[id];
    }

    function acceptOffer(uint256 id) external {
        Offer memory offer = take(id);
        require(msg.sender != offer.maker, "Own offer");
        inventory[msg.sender][offer.want] -= offer.price;
        inventory[offer.maker][offer.want] += offer.price;
        inventory[msg.sender][offer.give] += offer.amount;
        emit Closed(id, msg.sender, true);
    }

    function cancelOffer(uint256 id) external {
        Offer memory offer = take(id);
        require(msg.sender == offer.maker, "Maker only");
        inventory[msg.sender][offer.give] += offer.amount;
        emit Closed(id, msg.sender, false);
    }

    function pay(uint256 ore, uint256 amount) private {
        require(inventory[msg.sender][ore] >= amount, "Missing materials");
        inventory[msg.sender][ore] -= amount;
    }

    function craft(uint8 item) external {
        require(item < 9 && item != 5, "Invalid recipe");
        if (item >= 6) {
            require(city[0] == 60 && city[1] == 35 && city[2] == 15, "Foundry incomplete");
            pay(1,22); pay(2,12); pay(3,6);
            inventory[msg.sender][item]++;
        } else {
            uint256 level = upgrades[msg.sender][item] + 1;
            if (item == 0) {
                require(level <= 3, "Max pickaxe");
                if (level == 1) { pay(0,4); pay(1,2); }
                if (level == 2) { pay(1,8); pay(2,4); }
                if (level == 3) { pay(2,12); pay(3,4); pay(6,1); }
            } else if (item == 1) {
                pay(1,4*level); pay(2,2*level);
                if (level >= 3) pay(3,level);
                if (level >= 5) pay(4,level);
                if (level >= 7) pay(5,1);
            } else if (item == 2) {
                pay(0,6*level); pay(1,2*level);
            } else if (item == 3) {
                require(level == 1, "Scanner owned");
                pay(2,4); pay(3,2); pay(8,1);
            } else {
                require(level == 1, "Magnet owned");
                pay(4,2); pay(6,1); pay(7,1); pay(8,1);
            }
            upgrades[msg.sender][item] = level;
        }
        emit Crafted(msg.sender, item);
    }

    function contribute(uint8 ore, uint256 amount) external {
        require(ore < 3 && amount > 0, "Invalid ore");
        uint256[3] memory goal = [uint256(60),35,15];
        require(city[ore] + amount <= goal[ore], "Goal reached");
        pay(ore, amount);
        city[ore] += amount;
        emit Donated(msg.sender, ore, amount);
    }

    function profile(address user, uint256 offset) external view returns (
        uint256[9] memory, uint256[5] memory, uint256[3] memory, Offer[] memory, bool
    ) {
        uint256 size = active.length > offset ? active.length - offset : 0;
        Offer[] memory page = new Offer[](size > 20 ? 20 : size);
        for (uint256 i; i < page.length; ++i) page[i] = active[active.length - offset - i - 1];
        return (inventory[user], upgrades[user], city, page, size > 20);
    }
}
