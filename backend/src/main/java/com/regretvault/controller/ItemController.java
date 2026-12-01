package com.regretvault.controller;

import com.regretvault.entity.Item;
import com.regretvault.repository.ItemRepository;
import org.springframework.data.domain.Sort;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Exposes read endpoints for flash-sale drop inventory.
 */
@RestController
@RequestMapping("/api/items")
public class ItemController {

    private final ItemRepository itemRepository;

    public ItemController(ItemRepository itemRepository) {
        this.itemRepository = itemRepository;
    }

    @GetMapping
    public List<Item> listItems() {
        return itemRepository.findAll(Sort.by(Sort.Direction.ASC, "id"));
    }
}
